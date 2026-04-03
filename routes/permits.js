const express = require('express');

function permitRoutes(db, authMiddleware) {
  const router = express.Router();

  router.use(authMiddleware);

  // GET /api/permits — list permits for authenticated client, filtered by their trades
  router.get('/', (req, res) => {
    const { id, trades } = req.user;
    if (!trades || trades.length === 0) {
      return res.json([]);
    }

    const placeholders = trades.map(() => '?').join(',');
    const params = [id, ...trades];

    let query = `SELECT * FROM permits WHERE client_id = ? AND trade IN (${placeholders})`;

    // Optional filters
    if (req.query.status) {
      query += ' AND status = ?';
      params.push(req.query.status);
    }
    if (req.query.source) {
      query += ' AND source = ?';
      params.push(req.query.source);
    }
    if (req.query.trade) {
      if (!trades.includes(req.query.trade)) {
        return res.status(403).json({ error: 'Trade not authorized' });
      }
      query += ' AND trade = ?';
      params.push(req.query.trade);
    }
    if (req.query.min_score) {
      query += ' AND score >= ?';
      params.push(parseFloat(req.query.min_score));
    }

    query += ' ORDER BY score DESC, scraped_at DESC LIMIT ?';
    params.push(parseInt(req.query.limit) || 100);

    const permits = db.prepare(query).all(...params);
    res.json(permits);
  });

  // GET /api/permits/:id
  router.get('/:id', (req, res) => {
    const { id, trades } = req.user;
    const placeholders = trades.map(() => '?').join(',');
    const permit = db.prepare(
      `SELECT * FROM permits WHERE id = ? AND client_id = ? AND trade IN (${placeholders})`
    ).get(req.params.id, id, ...trades);

    if (!permit) {
      return res.status(404).json({ error: 'Permit not found' });
    }
    res.json(permit);
  });

  // PATCH /api/permits/:id/status — update permit status (e.g., reject)
  router.patch('/:id/status', (req, res) => {
    const { id, trades } = req.user;
    const { status } = req.body;
    const allowed = ['new', 'enriched', 'queued', 'sent', 'replied', 'rejected'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed: ${allowed.join(', ')}` });
    }

    const placeholders = trades.map(() => '?').join(',');
    const permit = db.prepare(
      `SELECT id FROM permits WHERE id = ? AND client_id = ? AND trade IN (${placeholders})`
    ).get(req.params.id, id, ...trades);

    if (!permit) {
      return res.status(404).json({ error: 'Permit not found' });
    }

    db.prepare('UPDATE permits SET status = ? WHERE id = ?').run(status, permit.id);
    res.json({ id: permit.id, status });
  });

  return router;
}

module.exports = permitRoutes;
