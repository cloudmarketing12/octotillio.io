const fs = require('fs');
const path = require('path');

async function runAllSources(db) {
  const sourcesDir = path.join(__dirname, 'sources');
  const files = fs.readdirSync(sourcesDir).filter(f => f.endsWith('.js'));

  console.log(`[scraper] Found ${files.length} source module(s): ${files.join(', ')}`);

  const activeClients = db.prepare(
    "SELECT * FROM clients WHERE status = 'active' AND role = 'client'"
  ).all();

  if (activeClients.length === 0) {
    console.log('[scraper] No active clients — skipping');
    return;
  }

  for (const file of files) {
    const source = require(path.join(sourcesDir, file));
    console.log(`[scraper] Running source: ${source.name}`);

    for (const client of activeClients) {
      const trades = JSON.parse(client.trades);
      const territory = client.territory_geojson ? JSON.parse(client.territory_geojson) : null;

      try {
        await source.run(db, client.id, trades, territory);
      } catch (err) {
        console.error(`[scraper] Error running ${source.name} for client ${client.id}:`, err.message);
      }
    }
  }

  console.log('[scraper] All sources complete');
}

module.exports = { runAllSources };
