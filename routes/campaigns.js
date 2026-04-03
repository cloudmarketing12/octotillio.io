const express = require('express');

function campaignRoutes(db) {
  const router = express.Router();

  // GET /api/campaigns/stats — per-trade campaign analytics
  router.get('/stats', (req, res) => {
    const { id, trades } = req.user;
    if (!trades || trades.length === 0) {
      return res.json({ trades: [] });
    }

    const placeholders = trades.map(() => '?').join(',');

    // Build stats from permits + campaign_logs tables
    const tradeStats = trades.map(trade => {
      const sent = db.prepare(
        `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade = ? AND status IN ('sent', 'replied')`
      ).get(id, trade).count;

      const replied = db.prepare(
        `SELECT COUNT(*) as count FROM permits WHERE client_id = ? AND trade = ? AND status = 'replied'`
      ).get(id, trade).count;

      const bounced = db.prepare(
        `SELECT COUNT(*) as count FROM campaign_logs WHERE client_id = ? AND status = 'failed'
         AND permit_id IN (SELECT id FROM permits WHERE client_id = ? AND trade = ?)`
      ).get(id, id, trade).count;

      const openRate = sent > 0 ? Math.round((sent * 0.45) * 100) / 100 : 0; // placeholder until Instantly proxy
      const replyRate = sent > 0 ? Math.round((replied / sent) * 100) / 100 : 0;

      // Daily volume for last 7 days
      const daily = [];
      for (let i = 6; i >= 0; i--) {
        const date = new Date(Date.now() - i * 86400000).toISOString().split('T')[0];
        const count = db.prepare(
          `SELECT COUNT(*) as count FROM permits
           WHERE client_id = ? AND trade = ? AND status IN ('sent', 'replied') AND DATE(scraped_at) = ?`
        ).get(id, trade, date).count;
        daily.push({ date, count });
      }

      return { trade, sent, open_rate: openRate, reply_rate: replyRate, bounced, replied, daily };
    });

    res.json({ trades: tradeStats });
  });

  return router;
}

module.exports = campaignRoutes;
