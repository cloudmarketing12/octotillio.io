require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const cron = require('node-cron');

const migrate = require('./db/migrate');
const seedAdmin = require('./db/seed');
const { authMiddleware, adminMiddleware } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const permitRoutes = require('./routes/permits');
const invoiceAdminRoutes = require('./routes/admin/invoices');
const clientAdminRoutes = require('./routes/admin/clients');
const adminDashboardRoutes = require('./routes/admin/dashboard');
const adminPipelineRoutes = require('./routes/admin/pipeline');
const adminSystemRoutes = require('./routes/admin/system');
const clientMeRoutes = require('./routes/client/me');
const billingRoutes = require('./routes/client/billing');
const dashboardRoutes = require('./routes/dashboard');
const leadsRoutes = require('./routes/leads');
const campaignRoutes = require('./routes/campaigns');
const { runAllSources } = require('./scraper');
const { enrichNewPermits } = require('./services/enrichment');
const { scorePermits } = require('./services/scoring');
const { runOutreachQueue } = require('./outreach/queue');
const { generateWeeklyReports, cleanOldReports } = require('./reports/generate');
const reportsRoutes = require('./routes/reports');
const { sanitizeBody } = require('./middleware/sanitize');

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'db', 'ocotillio.db');

// Initialize database
const db = migrate(DB_PATH);

// Express app
const app = express();

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // CSP handled by SPA
}));

// CORS — restrict to known origins in production
const allowedOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
  : null; // null = allow all in dev

app.use(cors({
  origin: allowedOrigins || (process.env.NODE_ENV === 'production' ? false : true),
  credentials: true,
}));

app.use(express.json({ limit: '1mb' }));
app.use(sanitizeBody);

// Rate limiters
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,                   // 10 attempts per window
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,  // 1 minute
  max: 120,              // 120 requests per minute
  message: { error: 'Too many requests. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply API rate limit to all /api routes
app.use('/api/', apiLimiter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth routes (public) — login gets stricter rate limit
app.use('/api/auth', loginLimiter, authRoutes(db));

// Protected routes
app.use('/api/permits', permitRoutes(db, authMiddleware(db)));

// Admin routes
app.use('/api/admin/invoices', adminMiddleware(db), invoiceAdminRoutes(db));
app.use('/api/admin/clients', adminMiddleware(db), clientAdminRoutes(db));
app.use('/api/admin/dashboard', adminMiddleware(db), adminDashboardRoutes(db));
app.use('/api/admin', adminMiddleware(db), adminPipelineRoutes(db, runAllSources, enrichNewPermits, scorePermits));
app.use('/api/admin/system', adminMiddleware(db), adminSystemRoutes(db));

app.get('/api/admin/scraper-runs', adminMiddleware(db), (req, res) => {
  const runs = db.prepare('SELECT * FROM scraper_runs ORDER BY started_at DESC LIMIT 50').all();
  res.json(runs);
});

// Client self-service routes
app.use('/api/client/me', authMiddleware(db), clientMeRoutes(db));
app.use('/api/client/billing', authMiddleware(db), billingRoutes(db));

// Client portal API routes
app.use('/api/dashboard', authMiddleware(db), dashboardRoutes(db));
app.use('/api/leads', authMiddleware(db), leadsRoutes(db));
app.use('/api/campaigns', authMiddleware(db), campaignRoutes(db));
app.use('/api/reports', authMiddleware(db), reportsRoutes(db));

// Serve client SPA
app.use(express.static(path.join(__dirname, 'client', 'dist')));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'client', 'dist', 'index.html'));
});

// API 404 catch-all — must come after all routes but before SPA fallback-miss
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Custom error handler — suppress stack traces in production
app.use((err, _req, res, _next) => {
  console.error('[error]', err.message);
  const status = err.status || 500;
  res.status(status).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

// Pipeline: scrape → enrich → score for a single client
async function runPipeline(clientId) {
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId);
  if (!client || client.status !== 'active') return;

  const trades = JSON.parse(client.trades);
  const territory = client.territory_geojson ? JSON.parse(client.territory_geojson) : null;

  // Step 1: Scrape
  await runAllSources(db);

  // Step 2: Enrich
  await enrichNewPermits(db, clientId);

  // Step 3: Score
  scorePermits(db, clientId);
}

// Daily cron: 7:00 AM — mark overdue invoices and suspend delinquent clients
cron.schedule('0 7 * * *', () => {
  console.log('[cron] Checking overdue invoices');
  try {
    const today = new Date().toISOString().split('T')[0];
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Flip pending → overdue where due_date < today
    const overdueResult = db.prepare(
      `UPDATE invoices SET status = 'overdue' WHERE status = 'pending' AND due_date < ?`
    ).run(today);
    if (overdueResult.changes > 0) {
      console.log(`[cron] Marked ${overdueResult.changes} invoice(s) as overdue`);
    }

    // Suspend clients with invoices more than 7 days overdue
    const delinquent = db.prepare(
      `SELECT DISTINCT client_id FROM invoices WHERE status = 'overdue' AND due_date < ?`
    ).all(sevenDaysAgo);

    for (const { client_id } of delinquent) {
      const client = db.prepare("SELECT id, company_name, status FROM clients WHERE id = ?").get(client_id);
      if (client && client.status !== 'suspended' && client.status !== 'cancelled') {
        db.prepare("UPDATE clients SET status = 'suspended' WHERE id = ?").run(client_id);
        console.log(`[cron] Suspended client ${client_id} (${client.company_name}) — invoice more than 7 days overdue`);
      }
    }
  } catch (err) {
    console.error('[cron] Overdue invoice check error:', err.message);
  }
});

// Every 15 minutes — outreach queue worker
cron.schedule('*/15 * * * *', async () => {
  console.log('[cron] Running outreach queue');
  try {
    await runOutreachQueue(db);
  } catch (err) {
    console.error('[cron] Outreach queue error:', err.message);
  }
});

// Weekly: Monday 7:00 AM — generate and email PDF reports
cron.schedule('0 7 * * 1', async () => {
  console.log('[cron] Generating weekly reports');
  try {
    await generateWeeklyReports(db);
  } catch (err) {
    console.error('[cron] Report generation error:', err.message);
  }
});

// Weekly: Sunday midnight — clean reports older than 90 days
cron.schedule('0 0 * * 0', () => {
  console.log('[cron] Cleaning old reports');
  try {
    cleanOldReports(db);
  } catch (err) {
    console.error('[cron] Report cleanup error:', err.message);
  }
});

// Daily cron: 6:00 AM — scrape, enrich, score for all active clients
cron.schedule('0 6 * * *', async () => {
  console.log('[cron] Starting daily pipeline');
  try {
    // Scrape all sources for all clients
    await runAllSources(db);

    // Enrich and score per client
    const clients = db.prepare("SELECT id FROM clients WHERE status = 'active'").all();
    for (const client of clients) {
      await enrichNewPermits(db, client.id);
      scorePermits(db, client.id);
    }
    console.log('[cron] Daily pipeline complete');
  } catch (err) {
    console.error('[cron] Pipeline error:', err.message);
  }
});

// Start server
async function start() {
  await seedAdmin(db);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Ocotillio running on port ${PORT}`);
    console.log(`[server] Database: ${DB_PATH}`);
    console.log(`[server] Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

start().catch(err => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});

module.exports = app;
