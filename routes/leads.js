const express = require('express');

function leadsRoutes(db) {
  const router = express.Router();

  // GET /api/leads — paginated, filtered leads
  router.get('/', (req, res) => {
    const { id, trades } = req.user;
    if (!trades || trades.length === 0) {
      return res.json({ leads: [], total: 0, page: 1, limit: 50 });
    }

    const placeholders = trades.map(() => '?').join(',');
    const params = [id, ...trades];
    const countParams = [id, ...trades];

    let where = `WHERE client_id = ? AND trade IN (${placeholders})`;

    if (req.query.trade) {
      if (!trades.includes(req.query.trade)) {
        return res.status(403).json({ error: 'Trade not authorized' });
      }
      where += ' AND trade = ?';
      params.push(req.query.trade);
      countParams.push(req.query.trade);
    }
    if (req.query.status) {
      where += ' AND status = ?';
      params.push(req.query.status);
      countParams.push(req.query.status);
    }
    if (req.query.min_value) {
      where += ' AND permit_value >= ?';
      params.push(parseFloat(req.query.min_value));
      countParams.push(parseFloat(req.query.min_value));
    }
    if (req.query.search) {
      where += ' AND address LIKE ?';
      const term = `%${req.query.search}%`;
      params.push(term);
      countParams.push(term);
    }

    const total = db.prepare(`SELECT COUNT(*) as count FROM permits ${where}`).get(...countParams).count;

    let orderBy = 'ORDER BY score DESC, scraped_at DESC';
    if (req.query.sort === 'value') orderBy = 'ORDER BY permit_value DESC';
    if (req.query.sort === 'recency') orderBy = 'ORDER BY scraped_at DESC';

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 50));
    const offset = (page - 1) * limit;

    params.push(limit, offset);

    const leads = db.prepare(
      `SELECT id, address, trade, permit_value, has_contact_info, score, status, review_expires_at, scraped_at
       FROM permits ${where} ${orderBy} LIMIT ? OFFSET ?`
    ).all(...params);

    res.json({ leads, total, page, limit });
  });

  // GET /api/leads/:id — single lead detail
  router.get('/:id', (req, res) => {
    const { id, trades } = req.user;
    const placeholders = trades.map(() => '?').join(',');
    const lead = db.prepare(
      `SELECT * FROM permits WHERE id = ? AND client_id = ? AND trade IN (${placeholders})`
    ).get(req.params.id, id, ...trades);

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    // Build score breakdown
    const weights = req.user.scoring_weights || { value: 5, recency: 3, proximity: 2 };
    const breakdown = buildScoreBreakdown(lead, weights);

    res.json({ ...lead, score_breakdown: breakdown });
  });

  // PATCH /api/leads/:id/approve
  router.patch('/:id/approve', (req, res) => {
    const { id, trades, review_window_enabled } = req.user;
    if (!review_window_enabled) {
      return res.status(400).json({ error: 'Review window is not enabled' });
    }

    const placeholders = trades.map(() => '?').join(',');
    const lead = db.prepare(
      `SELECT id, status FROM permits WHERE id = ? AND client_id = ? AND trade IN (${placeholders})`
    ).get(req.params.id, id, ...trades);

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }
    if (lead.status !== 'enriched' && lead.status !== 'queued') {
      return res.status(400).json({ error: 'Lead cannot be approved in current status' });
    }

    db.prepare("UPDATE permits SET status = 'queued', approved = 1 WHERE id = ?").run(lead.id);
    res.json({ id: lead.id, status: 'queued', approved: true });
  });

  // PATCH /api/leads/:id/reject
  router.patch('/:id/reject', (req, res) => {
    const { id, trades } = req.user;
    const placeholders = trades.map(() => '?').join(',');
    const lead = db.prepare(
      `SELECT id, status FROM permits WHERE id = ? AND client_id = ? AND trade IN (${placeholders})`
    ).get(req.params.id, id, ...trades);

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }
    if (lead.status === 'sent' || lead.status === 'replied') {
      return res.status(400).json({ error: 'Cannot reject a lead that has already been sent' });
    }

    db.prepare("UPDATE permits SET status = 'rejected' WHERE id = ?").run(lead.id);
    res.json({ id: lead.id, status: 'rejected' });
  });

  return router;
}

function buildScoreBreakdown(lead, weights) {
  // Value score
  const v = lead.permit_value || 0;
  let valueScore = 0;
  if (v >= 600000) valueScore = 10;
  else if (v >= 400000) valueScore = 9;
  else if (v >= 200000) valueScore = 8;
  else if (v >= 100000) valueScore = 7;
  else if (v >= 75000) valueScore = 6;
  else if (v >= 50000) valueScore = 5;
  else if (v >= 35000) valueScore = 4;
  else if (v >= 25000) valueScore = 3;
  else valueScore = 1;

  // Recency score
  const hoursAgo = lead.scraped_at
    ? (Date.now() - new Date(lead.scraped_at).getTime()) / 3600000
    : 999;
  let recencyScore = 0;
  if (hoursAgo < 6) recencyScore = 10;
  else if (hoursAgo < 12) recencyScore = 8;
  else if (hoursAgo < 24) recencyScore = 5;
  else if (hoursAgo < 48) recencyScore = 2;

  // Proximity placeholder
  const proximityScore = 5;

  return {
    value: { score: valueScore, weight: weights.value, weighted: valueScore * weights.value },
    recency: { score: recencyScore, weight: weights.recency, weighted: recencyScore * weights.recency },
    proximity: { score: proximityScore, weight: weights.proximity, weighted: proximityScore * weights.proximity },
    total: lead.score,
  };
}

module.exports = leadsRoutes;
