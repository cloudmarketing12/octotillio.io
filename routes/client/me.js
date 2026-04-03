const express = require('express');
const bcrypt = require('bcrypt');

function clientMeRoutes(db) {
  const router = express.Router();

  // GET /api/client/me — own account info
  router.get('/', (req, res) => {
    const client = db.prepare(
      `SELECT id, email, company_name, status, role, trades, territory_geojson, monthly_rate,
              weekly_lead_cap, review_window_enabled, scoring_weights, outreach_paused,
              outreach_send_days, outreach_send_hour, suppression_list, created_at
       FROM clients WHERE id = ?`
    ).get(req.user.id);

    if (!client) {
      return res.status(404).json({ error: 'Account not found' });
    }

    res.json({
      ...client,
      trades: JSON.parse(client.trades),
      territory_geojson: client.territory_geojson ? JSON.parse(client.territory_geojson) : null,
      scoring_weights: JSON.parse(client.scoring_weights),
      outreach_send_days: JSON.parse(client.outreach_send_days),
      suppression_list: JSON.parse(client.suppression_list),
      review_window_enabled: !!client.review_window_enabled,
      outreach_paused: !!client.outreach_paused,
    });
  });

  // PATCH /api/client/me/settings — update own settings only
  router.patch('/settings', (req, res) => {
    const allowedFields = [
      'territory_geojson', 'weekly_lead_cap', 'review_window_enabled',
      'scoring_weights', 'outreach_paused', 'outreach_send_days',
      'outreach_send_hour', 'suppression_list',
    ];
    const jsonFields = ['territory_geojson', 'scoring_weights', 'outreach_send_days', 'suppression_list'];
    const boolFields = ['review_window_enabled', 'outreach_paused'];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] === undefined) continue;

      if (jsonFields.includes(field)) {
        updates[field] = typeof req.body[field] === 'string'
          ? req.body[field]
          : JSON.stringify(req.body[field]);
      } else if (boolFields.includes(field)) {
        updates[field] = req.body[field] ? 1 : 0;
      } else {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid settings fields provided' });
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), req.user.id];
    db.prepare(`UPDATE clients SET ${setClauses} WHERE id = ?`).run(...values);

    const updated = db.prepare(
      `SELECT id, email, company_name, status, role, trades, territory_geojson, monthly_rate,
              weekly_lead_cap, review_window_enabled, scoring_weights, outreach_paused,
              outreach_send_days, outreach_send_hour, suppression_list, created_at
       FROM clients WHERE id = ?`
    ).get(req.user.id);

    res.json({
      ...updated,
      trades: JSON.parse(updated.trades),
      territory_geojson: updated.territory_geojson ? JSON.parse(updated.territory_geojson) : null,
      scoring_weights: JSON.parse(updated.scoring_weights),
      outreach_send_days: JSON.parse(updated.outreach_send_days),
      suppression_list: JSON.parse(updated.suppression_list),
      review_window_enabled: !!updated.review_window_enabled,
      outreach_paused: !!updated.outreach_paused,
    });
  });

  // POST /api/client/me/change-password — change own password
  router.post('/change-password', async (req, res) => {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'current_password and new_password are required' });
    }

    const client = db.prepare('SELECT password_hash FROM clients WHERE id = ?').get(req.user.id);
    const valid = await bcrypt.compare(current_password, client.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const new_hash = await bcrypt.hash(new_password, 12);
    db.prepare('UPDATE clients SET password_hash = ? WHERE id = ?').run(new_hash, req.user.id);

    res.json({ success: true });
  });

  // GET /api/client/me/invoices — own invoice history
  router.get('/invoices', (req, res) => {
    const invoices = db.prepare(
      `SELECT id, amount_cents, due_date, paid_date, status, notes, created_at
       FROM invoices WHERE client_id = ? ORDER BY created_at DESC`
    ).all(req.user.id);

    res.json(invoices);
  });

  return router;
}

module.exports = clientMeRoutes;
