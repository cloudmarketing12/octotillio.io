const express = require('express');

function adminSystemRoutes(db) {
  const router = express.Router();

  // GET /api/admin/system — health data: last runs, error log, per-client stats
  router.get('/', (req, res) => {
    // Last 10 scraper runs
    const recent_runs = db.prepare(
      'SELECT * FROM scraper_runs ORDER BY started_at DESC LIMIT 10'
    ).all();

    // Last 50 errors from scraper runs
    const error_log = db.prepare(
      "SELECT sr.*, c.company_name FROM scraper_runs sr LEFT JOIN clients c ON sr.client_id = c.id WHERE sr.errors IS NOT NULL AND sr.errors != '[]' ORDER BY sr.started_at DESC LIMIT 50"
    ).all();

    // Per-client pipeline stats
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

    const clients = db.prepare(
      "SELECT id, company_name, status FROM clients WHERE role = 'client' AND status = 'active'"
    ).all();

    const per_client = clients.map(c => {
      const permits_this_month = db.prepare(
        'SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND scraped_at >= ?'
      ).get(c.id, monthStart).n;

      const total_permits = db.prepare(
        'SELECT COUNT(*) AS n FROM permits WHERE client_id = ?'
      ).get(c.id).n;

      const enriched = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND status != 'new'"
      ).get(c.id).n;

      const emails_sent = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND status IN ('sent', 'replied')"
      ).get(c.id).n;

      const replied = db.prepare(
        "SELECT COUNT(*) AS n FROM permits WHERE client_id = ? AND status = 'replied'"
      ).get(c.id).n;

      const last_run = db.prepare(
        'SELECT completed_at FROM scraper_runs WHERE client_id = ? ORDER BY completed_at DESC LIMIT 1'
      ).get(c.id);

      return {
        client_id: c.id,
        company_name: c.company_name,
        status: c.status,
        permits_this_month,
        enrichment_rate: total_permits > 0 ? Math.round((enriched / total_permits) * 100) : 0,
        emails_sent,
        reply_rate: emails_sent > 0 ? Math.round((replied / emails_sent) * 100) : 0,
        last_run: last_run ? last_run.completed_at : null,
      };
    });

    // Enrichment pending count
    const pending_enrichment = db.prepare(
      "SELECT COUNT(*) AS n FROM permits WHERE status = 'new'"
    ).get().n;

    // Last enrichment run approximation (last scraper run with permits_saved > 0)
    const last_enrichment = db.prepare(
      'SELECT completed_at FROM scraper_runs WHERE permits_saved > 0 ORDER BY completed_at DESC LIMIT 1'
    ).get();

    res.json({
      recent_runs,
      error_log,
      per_client,
      pending_enrichment,
      last_enrichment: last_enrichment ? last_enrichment.completed_at : null,
    });
  });

  // GET /api/admin/instantly/status — ping Instantly V2 API
  router.get('/instantly/status', async (req, res) => {
    const apiKey = process.env.INSTANTLY_API_KEY;
    if (!apiKey) {
      return res.json({ connected: false, error: 'INSTANTLY_API_KEY not configured' });
    }

    try {
      const response = await fetch('https://api.instantly.ai/api/v2/campaigns?limit=1', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });

      if (!response.ok) {
        return res.json({ connected: false, error: `API returned ${response.status}` });
      }

      const data = await response.json();
      res.json({
        connected: true,
        campaigns_count: Array.isArray(data) ? data.length : (data.items ? data.items.length : 0),
      });
    } catch (err) {
      res.json({ connected: false, error: err.message });
    }
  });

  return router;
}

module.exports = adminSystemRoutes;
