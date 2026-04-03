const express = require('express');

function dashboardRoutes(db) {
  const router = express.Router();

  // GET /api/dashboard/summary
  router.get('/summary', (req, res) => {
    const { id, trades } = req.user;
    if (!trades || trades.length === 0) {
      return res.json({
        metrics: { new_today: 0, enriched: 0, emails_sent: 0, replies: 0 },
        funnel: { scraped: 0, enriched: 0, emailed: 0, replied: 0 },
        recent_leads: [],
        outreach_paused: req.user.outreach_paused,
        review_window_enabled: req.user.review_window_enabled,
      });
    }

    const placeholders = trades.map(() => '?').join(',');
    const baseParams = [id, ...trades];

    const today = new Date().toISOString().split('T')[0];

    // Metric cards
    const newToday = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders}) AND status = 'new' AND DATE(scraped_at) = ?`
    ).get(...baseParams, today).count;

    const enriched = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders}) AND status IN ('enriched', 'queued', 'sent', 'replied')`
    ).get(...baseParams).count;

    const emailsSent = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders}) AND status IN ('sent', 'replied')`
    ).get(...baseParams).count;

    const replies = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders}) AND status = 'replied'`
    ).get(...baseParams).count;

    // Pipeline funnel
    const scraped = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders})`
    ).get(...baseParams).count;

    const enrichedTotal = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders}) AND status NOT IN ('new', 'rejected')`
    ).get(...baseParams).count;

    const emailed = db.prepare(
      `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade IN (${placeholders}) AND status IN ('sent', 'replied')`
    ).get(...baseParams).count;

    const replied = replies;

    // Recent leads (last 20)
    const recentLeads = db.prepare(
      `SELECT id, address, trade, permit_value, status, review_expires_at, scraped_at
       FROM permits WHERE client_id = ? AND trade IN (${placeholders})
       ORDER BY scraped_at DESC LIMIT 20`
    ).all(...baseParams);

    res.json({
      metrics: {
        new_today: newToday,
        enriched,
        emails_sent: emailsSent,
        replies,
      },
      funnel: {
        scraped,
        enriched: enrichedTotal,
        emailed,
        replied,
      },
      recent_leads: recentLeads,
      outreach_paused: req.user.outreach_paused,
      review_window_enabled: req.user.review_window_enabled,
    });
  });

  return router;
}

module.exports = dashboardRoutes;
