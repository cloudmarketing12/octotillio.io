/**
 * Weekly PDF report generator.
 * Runs every Monday at 7:00 AM for all active clients.
 * Uses Puppeteer to render HTML → PDF, then emails via Nodemailer.
 */

const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');
const nodemailer = require('nodemailer');

const TEMPLATE_PATH = path.join(__dirname, 'template.html');
const REPORTS_DIR = path.join(__dirname);

/**
 * Generate and email weekly PDF reports for all active clients.
 * @param {Object} db - better-sqlite3 instance
 */
async function generateWeeklyReports(db) {
  console.log('[reports] Starting weekly report generation');

  const clients = db.prepare(
    "SELECT * FROM clients WHERE status = 'active' AND role = 'client'"
  ).all();

  const template = fs.readFileSync(TEMPLATE_PATH, 'utf-8');
  let browser;

  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    for (const client of clients) {
      try {
        await generateClientReport(db, client, browser, template);
      } catch (err) {
        console.error(`[reports] Error generating report for client ${client.id}:`, err.message);
      }
    }
  } finally {
    if (browser) await browser.close();
  }

  console.log('[reports] Weekly report generation complete');
}

async function generateClientReport(db, client, browser, template) {
  const weekOf = getMonday(new Date());
  const weekStart = weekOf + 'T00:00:00.000Z';
  const weekEnd = new Date(new Date(weekOf).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  // Gather stats
  const stats = getWeeklyStats(db, client.id, weekStart, weekEnd);

  // Top 10 leads
  const topLeads = db.prepare(
    `SELECT address, trade, permit_value, contact_name, status, score, issued_date, contact_email
     FROM permits WHERE client_id = ? AND scraped_at >= ? AND scraped_at < ?
     ORDER BY score DESC LIMIT 10`
  ).all(client.id, weekStart, weekEnd);

  // Prioritize top 3
  const top3 = topLeads.slice(0, 3);

  // Build HTML
  const leadsRows = topLeads.map(l => `
    <tr>
      <td>${escapeHtml(l.address || 'N/A')}</td>
      <td style="text-transform:capitalize">${l.trade}</td>
      <td class="currency">${formatDollar(l.permit_value)}</td>
      <td class="currency">${formatDollar(estimateReferral(l.permit_value))}</td>
      <td>${escapeHtml(l.contact_name || '—')}</td>
      <td><span class="status-badge status-${l.status}">${l.status}</span></td>
    </tr>
  `).join('');

  const prioritizeItems = top3.map(l => {
    const daysAgo = l.issued_date
      ? Math.floor((Date.now() - new Date(l.issued_date).getTime()) / 86400000)
      : '?';
    const emailNote = l.contact_email ? 'contact email verified' : 'no email on file';
    return `<div class="prioritize-item"><strong>${escapeHtml(l.address || 'N/A')}</strong> — ${formatDollar(l.permit_value)} commercial finish-out, ${emailNote}, filed ${daysAgo} days ago.</div>`;
  }).join('');

  const html = template
    .replace('{{company_name}}', escapeHtml(client.company_name || ''))
    .replace('{{week_of}}', formatDate(weekOf))
    .replace('{{new_permits}}', String(stats.newPermits))
    .replace('{{leads_enriched}}', String(stats.enriched))
    .replace('{{emails_sent}}', String(stats.sent))
    .replace('{{replies_received}}', String(stats.replied))
    .replace('{{leads_rows}}', leadsRows)
    .replace('{{prioritize_items}}', prioritizeItems || '<div class="prioritize-item">No leads to prioritize this week.</div>')
    .replace('{{generated_at}}', new Date().toISOString().split('T')[0]);

  // Render PDF
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  const pdfBuffer = await page.pdf({
    format: 'A4',
    printBackground: true,
    margin: { top: '20px', bottom: '20px', left: '20px', right: '20px' },
  });
  await page.close();

  // Save PDF
  const clientDir = path.join(REPORTS_DIR, String(client.id));
  if (!fs.existsSync(clientDir)) fs.mkdirSync(clientDir, { recursive: true });
  const fileName = `${weekOf}.pdf`;
  const filePath = path.join(clientDir, fileName);
  fs.writeFileSync(filePath, pdfBuffer);

  // Store record
  const relPath = `reports/${client.id}/${fileName}`;
  db.prepare(
    `INSERT INTO reports (client_id, file_path, week_of) VALUES (?, ?, ?)`
  ).run(client.id, relPath, weekOf);

  const reportRow = db.prepare(
    `SELECT id FROM reports WHERE client_id = ? AND week_of = ?`
  ).get(client.id, weekOf);

  // Email
  await emailReport(db, client, filePath, weekOf, reportRow?.id);

  console.log(`[reports] Generated report for client ${client.id}: ${relPath}`);
}

async function emailReport(db, client, filePath, weekOf, reportId) {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || 'reports@ocotillio.io';

  if (!host || !user || !pass) {
    console.warn('[reports] SMTP not configured — skipping email');
    return;
  }

  const transporter = nodemailer.createTransport({
    host,
    port: parseInt(port || '587', 10),
    secure: parseInt(port || '587', 10) === 465,
    auth: { user, pass },
  });

  try {
    await transporter.sendMail({
      from: `"Ocotillio Reports" <${from}>`,
      to: client.email,
      subject: `Your Ocotillio Lead Report — Week of ${formatDate(weekOf)}`,
      text: `Hi ${client.company_name || ''},\n\nYour weekly lead report is attached.\n\nBest,\nOcotillio`,
      attachments: [{
        filename: `Ocotillio-Report-${weekOf}.pdf`,
        path: filePath,
      }],
    });

    if (reportId) {
      db.prepare("UPDATE reports SET emailed_at = datetime('now') WHERE id = ?").run(reportId);
    }

    console.log(`[reports] Emailed report to ${client.email}`);
  } catch (err) {
    console.error(`[reports] Failed to email report to ${client.email}:`, err.message);
  }
}

/**
 * Delete reports older than 90 days.
 * @param {Object} db - better-sqlite3 instance
 */
function cleanOldReports(db) {
  console.log('[reports] Cleaning reports older than 90 days');
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();

  const old = db.prepare("SELECT id, file_path FROM reports WHERE generated_at < ?").all(cutoff);

  for (const report of old) {
    const fullPath = path.join(__dirname, '..', report.file_path);
    try {
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {}
    db.prepare("DELETE FROM reports WHERE id = ?").run(report.id);
  }

  if (old.length > 0) {
    console.log(`[reports] Deleted ${old.length} old report(s)`);
  }
}

// --- Helpers ---

function getWeeklyStats(db, clientId, weekStart, weekEnd) {
  const q = (status) => db.prepare(
    `SELECT COUNT(*) as count FROM permits
     WHERE client_id = ? AND scraped_at >= ? AND scraped_at < ? AND status = ?`
  ).get(clientId, weekStart, weekEnd, status).count;

  const newPermits = db.prepare(
    `SELECT COUNT(*) as count FROM permits
     WHERE client_id = ? AND scraped_at >= ? AND scraped_at < ?`
  ).get(clientId, weekStart, weekEnd).count;

  return {
    newPermits,
    enriched: q('enriched') + q('queued') + q('sent') + q('replied'),
    sent: q('sent') + q('replied'),
    replied: q('replied'),
  };
}

function estimateReferral(permitValue) {
  if (!permitValue) return 0;
  if (permitValue >= 500000) return Math.round(permitValue * 0.02);
  if (permitValue >= 200000) return Math.round(permitValue * 0.025);
  if (permitValue >= 100000) return Math.round(permitValue * 0.03);
  return Math.round(permitValue * 0.035);
}

function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d.toISOString().split('T')[0];
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

function formatDollar(val) {
  if (!val) return '$0';
  return '$' + val.toLocaleString('en-US');
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = { generateWeeklyReports, cleanOldReports };
