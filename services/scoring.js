const centroid = require('@turf/centroid').default;
const distance = require('@turf/distance').default;
const { point } = require('@turf/helpers');

const COMMERCIAL_SUBTYPES = ['C-1000', 'C-1001', 'C-1002', 'C-323', 'C-324'];

function valueScore(permitValue) {
  if (!permitValue || permitValue < 25000) return 0;
  if (permitValue < 100000) return 3;
  if (permitValue < 300000) return 6;
  if (permitValue < 600000) return 8;
  return 10;
}

function recencyScore(issuedDate) {
  if (!issuedDate) return 0;
  const hours = (Date.now() - new Date(issuedDate).getTime()) / (1000 * 60 * 60);
  if (hours < 6) return 10;
  if (hours < 12) return 8;
  if (hours < 24) return 5;
  if (hours < 48) return 2;
  return 0;
}

function proximityScore(address, territoryGeojson) {
  if (!territoryGeojson || !address) return 0;

  // In production, address would be geocoded to coordinates.
  // This placeholder returns a mid-range score when territory is set but
  // geocoding is not yet integrated.
  try {
    const territory = typeof territoryGeojson === 'string' ? JSON.parse(territoryGeojson) : territoryGeojson;
    const center = centroid(territory);

    // TODO: integrate geocoding service to convert address → [lng, lat]
    // For now, return 0 (no proximity boost without coordinates)
    return 0;
  } catch {
    return 0;
  }
}

function commercialBonus(permitType) {
  if (!permitType) return 0;
  return COMMERCIAL_SUBTYPES.some(code => permitType.includes(code)) ? 2 : 0;
}

function calculateScore(permit, weights, territoryGeojson) {
  const w = weights || { value: 5, recency: 3, proximity: 2 };

  const vScore = valueScore(permit.permit_value);
  const rScore = recencyScore(permit.issued_date);
  const pScore = proximityScore(permit.address, territoryGeojson);
  const cBonus = commercialBonus(permit.permit_type);

  return (vScore * w.value) + (rScore * w.recency) + (pScore * w.proximity) + cBonus;
}

function scorePermits(db, clientId) {
  const client = db.prepare('SELECT scoring_weights, territory_geojson FROM clients WHERE id = ?').get(clientId);
  if (!client) return;

  const weights = JSON.parse(client.scoring_weights);
  const territory = client.territory_geojson;

  const permits = db.prepare(`
    SELECT * FROM permits WHERE client_id = ? AND status = 'enriched' AND score IS NULL
  `).all(clientId);

  if (permits.length === 0) return;

  console.log(`[scoring] Scoring ${permits.length} permits for client ${clientId}`);

  const updateStmt = db.prepare('UPDATE permits SET score = ? WHERE id = ?');
  const transaction = db.transaction(() => {
    for (const permit of permits) {
      const score = calculateScore(permit, weights, territory);
      updateStmt.run(score, permit.id);
    }
  });

  transaction();
  console.log(`[scoring] Done scoring for client ${clientId}`);
}

module.exports = { scorePermits, calculateScore };
