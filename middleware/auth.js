const jwt = require('jsonwebtoken');

function authMiddleware(db) {
  return (req, res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid authorization header' });
    }

    const token = header.slice(7);
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(payload.id);
    if (!client) {
      return res.status(401).json({ error: 'Account not found' });
    }
    if (client.role !== 'admin' && (client.status === 'suspended' || client.status === 'cancelled')) {
      return res.status(401).json({ error: 'Your account is inactive. Contact hello@ocotillio.io to resolve your billing.' });
    }

    req.user = {
      id: client.id,
      role: client.role,
      trades: JSON.parse(client.trades),
      territory_geojson: client.territory_geojson ? JSON.parse(client.territory_geojson) : null,
      review_window_enabled: !!client.review_window_enabled,
      outreach_paused: !!client.outreach_paused,
      weekly_lead_cap: client.weekly_lead_cap,
      scoring_weights: JSON.parse(client.scoring_weights),
    };

    next();
  };
}

function adminMiddleware(db) {
  const auth = authMiddleware(db);
  return (req, res, next) => {
    auth(req, res, (err) => {
      if (err) return next(err);
      if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
      }
      next();
    });
  };
}

module.exports = { authMiddleware, adminMiddleware };
