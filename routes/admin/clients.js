const express = require('express');
const bcrypt = require('bcrypt');

function clientAdminRoutes(db) {
  const router = express.Router();

  // POST /api/admin/clients — create new client account
  router.post('/', async (req, res) => {
    const {
      email,
      password,
      company_name,
      monthly_rate,
      trades,
      territory_geojson,
      weekly_lead_cap,
    } = req.body;

    if (!email || !password || !company_name || !trades) {
      return res.status(400).json({ error: 'email, password, company_name, and trades are required' });
    }
    if (!Array.isArray(trades) || trades.length === 0) {
      return res.status(400).json({ error: 'trades must be a non-empty array' });
    }
    const validTrades = ['electrical', 'plumbing', 'hvac'];
    for (const t of trades) {
      if (!validTrades.includes(t)) {
        return res.status(400).json({ error: `Invalid trade: ${t}. Must be electrical, plumbing, or hvac` });
      }
    }

    const existing = db.prepare('SELECT id FROM clients WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already in use' });
    }

    const password_hash = await bcrypt.hash(password, 12);

    const { admin_notes, client_campaign_ids } = req.body;

    const result = db.prepare(
      `INSERT INTO clients (email, password_hash, company_name, monthly_rate, trades, territory_geojson, weekly_lead_cap, admin_notes, client_campaign_ids, status, role)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'trial', 'client')`
    ).run(
      email,
      password_hash,
      company_name,
      monthly_rate || 0,
      JSON.stringify(trades),
      territory_geojson ? JSON.stringify(territory_geojson) : null,
      weekly_lead_cap != null ? weekly_lead_cap : 50,
      admin_notes || null,
      client_campaign_ids ? JSON.stringify(client_campaign_ids) : '[]'
    );

    const client = db.prepare(
      'SELECT id, email, company_name, status, role, trades, monthly_rate, weekly_lead_cap, admin_notes, client_campaign_ids, created_at FROM clients WHERE id = ?'
    ).get(result.lastInsertRowid);

    client.trades = JSON.parse(client.trades);
    client.client_campaign_ids = JSON.parse(client.client_campaign_ids);
    res.status(201).json(client);
  });

  // GET /api/admin/clients — list all clients with summary stats
  router.get('/', (req, res) => {
    const clients = db.prepare(
      "SELECT id, email, company_name, status, trades, monthly_rate, weekly_lead_cap, role, admin_notes, client_campaign_ids, created_at FROM clients WHERE role = 'client'"
    ).all();

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const result = clients.map(c => {
      const permits_scraped = db.prepare('SELECT COUNT(*) AS n FROM permits WHERE client_id = ?').get(c.id).n;
      const emails_sent = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND status IN ('sent', 'replied')"
      ).get(c.id).n;
      const replied = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND status = 'replied'"
      ).get(c.id).n;

      const leads_this_month = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND scraped_at >= ?"
      ).get(c.id, monthStart).n;
      const emails_this_month = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND status IN ('sent', 'replied') AND scraped_at >= ?"
      ).get(c.id, monthStart).n;

      const last_scrape_row = db.prepare(
        'SELECT completed_at FROM scraper_runs WHERE client_id = ? ORDER BY completed_at DESC LIMIT 1'
      ).get(c.id);

      const latest_invoice = db.prepare(
        'SELECT status FROM invoices WHERE client_id = ? ORDER BY created_at DESC LIMIT 1'
      ).get(c.id);

      const invoiceSummary = db.prepare(
        `SELECT status, COUNT(*) AS count FROM invoices WHERE client_id = ? GROUP BY status`
      ).all(c.id);

      return {
        ...c,
        trades: JSON.parse(c.trades),
        client_campaign_ids: JSON.parse(c.client_campaign_ids || '[]'),
        stats: {
          permits_scraped,
          emails_sent,
          replied,
          leads_this_month,
          emails_this_month,
          last_scrape: last_scrape_row ? last_scrape_row.completed_at : null,
          latest_invoice_status: latest_invoice ? latest_invoice.status : null,
          invoices: Object.fromEntries(invoiceSummary.map(r => [r.status, r.count])),
        },
      };
    });

    res.json(result);
  });

  // GET /api/admin/clients/:id — full client detail
  router.get('/:id', (req, res) => {
    const client = db.prepare(
      `SELECT id, email, company_name, status, role, trades, territory_geojson, monthly_rate,
              weekly_lead_cap, review_window_enabled, scoring_weights, outreach_paused,
              outreach_send_days, outreach_send_hour, suppression_list, admin_notes, client_campaign_ids, created_at
       FROM clients WHERE id = ? AND role = 'client'`
    ).get(req.params.id);

    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    // Parse JSON fields
    const parsed = {
      ...client,
      trades: JSON.parse(client.trades),
      territory_geojson: client.territory_geojson ? JSON.parse(client.territory_geojson) : null,
      scoring_weights: JSON.parse(client.scoring_weights),
      outreach_send_days: JSON.parse(client.outreach_send_days),
      suppression_list: JSON.parse(client.suppression_list),
      client_campaign_ids: JSON.parse(client.client_campaign_ids || '[]'),
      review_window_enabled: !!client.review_window_enabled,
      outreach_paused: !!client.outreach_paused,
    };

    const invoices = db.prepare(
      'SELECT * FROM invoices WHERE client_id = ? ORDER BY created_at DESC'
    ).all(req.params.id);

    const recent_permits = db.prepare(
      'SELECT * FROM permits WHERE client_id = ? ORDER BY scraped_at DESC LIMIT 25'
    ).all(req.params.id);

    const campaign_stats = db.prepare(
      `SELECT status, COUNT(*) AS count FROM permits WHERE client_id = ? GROUP BY status`
    ).all(req.params.id);

    res.json({
      ...parsed,
      invoices,
      recent_permits,
      campaign_stats: Object.fromEntries(campaign_stats.map(r => [r.status, r.count])),
    });
  });

  // PATCH /api/admin/clients/:id — update any client field
  router.patch('/:id', (req, res) => {
    const client = db.prepare("SELECT id FROM clients WHERE id = ? AND role = 'client'").get(req.params.id);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const allowedFields = [
      'status', 'monthly_rate', 'trades', 'territory_geojson', 'weekly_lead_cap',
      'outreach_paused', 'review_window_enabled', 'scoring_weights',
      'outreach_send_days', 'outreach_send_hour', 'suppression_list',
      'admin_notes', 'client_campaign_ids',
    ];

    const validStatuses = ['active', 'suspended', 'trial', 'cancelled'];
    const jsonFields = ['trades', 'territory_geojson', 'scoring_weights', 'outreach_send_days', 'suppression_list', 'client_campaign_ids'];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] === undefined) continue;

      if (field === 'status' && !validStatuses.includes(req.body[field])) {
        return res.status(400).json({ error: `Invalid status: ${req.body[field]}` });
      }

      if (jsonFields.includes(field)) {
        updates[field] = typeof req.body[field] === 'string'
          ? req.body[field]
          : JSON.stringify(req.body[field]);
      } else {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), req.params.id];
    db.prepare(`UPDATE clients SET ${setClauses} WHERE id = ?`).run(...values);

    const updated = db.prepare(
      `SELECT id, email, company_name, status, role, trades, territory_geojson, monthly_rate,
              weekly_lead_cap, review_window_enabled, scoring_weights, outreach_paused,
              outreach_send_days, outreach_send_hour, suppression_list, admin_notes, client_campaign_ids, created_at
       FROM clients WHERE id = ?`
    ).get(req.params.id);

    res.json({
      ...updated,
      trades: JSON.parse(updated.trades),
      territory_geojson: updated.territory_geojson ? JSON.parse(updated.territory_geojson) : null,
      scoring_weights: JSON.parse(updated.scoring_weights),
      outreach_send_days: JSON.parse(updated.outreach_send_days),
      suppression_list: JSON.parse(updated.suppression_list),
      client_campaign_ids: JSON.parse(updated.client_campaign_ids || '[]'),
      review_window_enabled: !!updated.review_window_enabled,
      outreach_paused: !!updated.outreach_paused,
    });
  });

  // POST /api/admin/clients/:id/reset-password — admin sets new password
  router.post('/:id/reset-password', async (req, res) => {
    const { new_password } = req.body;
    if (!new_password) {
      return res.status(400).json({ error: 'new_password is required' });
    }

    const client = db.prepare("SELECT id FROM clients WHERE id = ? AND role = 'client'").get(req.params.id);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const password_hash = await bcrypt.hash(new_password, 12);
    db.prepare('UPDATE clients SET password_hash = ? WHERE id = ?').run(password_hash, req.params.id);

    res.json({ success: true });
  });

  return router;
}

module.exports = clientAdminRoutes;
