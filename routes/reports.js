const express = require('express');
const path = require('path');
const fs = require('fs');

function reportsRoutes(db) {
  const router = express.Router();

  // GET /api/reports — list past reports for authenticated client
  router.get('/', (req, res) => {
    const reports = db.prepare(
      `SELECT id, week_of, generated_at, emailed_at
       FROM reports WHERE client_id = ?
       ORDER BY week_of DESC`
    ).all(req.user.id);

    const result = reports.map(r => ({
      id: r.id,
      week_of: r.week_of,
      generated_at: r.generated_at,
      download_url: `/api/reports/${r.id}/download`,
    }));

    res.json(result);
  });

  // GET /api/reports/:id/download — stream PDF to client
  router.get('/:id/download', (req, res) => {
    const report = db.prepare(
      'SELECT * FROM reports WHERE id = ? AND client_id = ?'
    ).get(req.params.id, req.user.id);

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    const filePath = path.join(__dirname, '..', report.file_path);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Report file not found on disk' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Ocotillio-Report-${report.week_of}.pdf"`);
    fs.createReadStream(filePath).pipe(res);
  });

  return router;
}

module.exports = reportsRoutes;
