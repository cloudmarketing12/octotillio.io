const express = require('express');

function adminPipelineRoutes(db, runAllSources, enrichNewPermits, scorePermits) {
  const router = express.Router();

  // POST /api/admin/run-scraper/:clientId — trigger scraper for one client
  router.post('/run-scraper/:clientId', (req, res) => {
    const clientId = parseInt(req.params.clientId);
    const client = db.prepare("SELECT id, status FROM clients WHERE id = ? AND role = 'client'").get(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    res.status(202).json({ status: 'started', clientId });

    // Run pipeline in background
    (async () => {
      try {
        console.log(`[admin] Running scraper for client ${clientId}`);
        await runAllSources(db);
        await enrichNewPermits(db, clientId);
        scorePermits(db, clientId);
        console.log(`[admin] Pipeline complete for client ${clientId}`);
      } catch (err) {
        console.error(`[admin] Pipeline error for client ${clientId}:`, err.message);
      }
    })();
  });

  // POST /api/admin/run-scraper-all — trigger scraper for all active clients
  router.post('/run-scraper-all', (req, res) => {
    res.status(202).json({ status: 'started' });

    (async () => {
      try {
        console.log('[admin] Running scraper for all active clients');
        await runAllSources(db);

        const clients = db.prepare("SELECT id FROM clients WHERE status = 'active' AND role = 'client'").all();
        for (const client of clients) {
          await enrichNewPermits(db, client.id);
          scorePermits(db, client.id);
        }
        console.log('[admin] Full pipeline complete');
      } catch (err) {
        console.error('[admin] Full pipeline error:', err.message);
      }
    })();
  });

  // POST /api/admin/run-enrichment/:clientId — trigger enrichment only
  router.post('/run-enrichment/:clientId', (req, res) => {
    const clientId = parseInt(req.params.clientId);
    const client = db.prepare("SELECT id FROM clients WHERE id = ? AND role = 'client'").get(clientId);
    if (!client) {
      return res.status(404).json({ error: 'Client not found' });
    }

    res.status(202).json({ status: 'started', clientId });

    (async () => {
      try {
        console.log(`[admin] Running enrichment for client ${clientId}`);
        await enrichNewPermits(db, clientId);
        scorePermits(db, clientId);
        console.log(`[admin] Enrichment complete for client ${clientId}`);
      } catch (err) {
        console.error(`[admin] Enrichment error for client ${clientId}:`, err.message);
      }
    })();
  });

  return router;
}

module.exports = adminPipelineRoutes;
