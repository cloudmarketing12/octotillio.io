const express = require('express');

function adminDashboardRoutes(db) {
  const router = express.Router();

  // GET /api/admin/dashboard — summary stats for overview page
  router.get('/', (req, res) => {
    const active_clients = db.prepare(
      "SELECT COUNT(*) AS n FROM clients WHERE status = 'active' AND role = 'client'"
    ).get().n;

    const total_mrr = db.prepare(
      "SELECT COALESCE(SUM(monthly_rate), 0) AS n FROM clients WHERE status = 'active' AND role = 'client'"
    ).get().n;

    const total_permits = db.prepare(
      'SELECT COUNT(*) AS n FROM permits'
    ).get().n;

    const total_emails = db.prepare(
      "SELECT COUNT(*) AS n FROM permits WHERE status IN ('sent', 'replied')"
    ).get().n;

    res.json({
      active_clients,
      total_mrr,
      total_permits,
      total_emails,
    });
  });

  return router;
}

module.exports = adminDashboardRoutes;
