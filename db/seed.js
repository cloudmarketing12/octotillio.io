const bcrypt = require('bcrypt');

async function seedAdmin(db) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.log('[seed] ADMIN_EMAIL or ADMIN_PASSWORD not set — skipping admin seed');
    return;
  }

  const existing = db.prepare('SELECT id FROM clients WHERE role = ?').get('admin');
  if (existing) {
    console.log('[seed] Admin account already exists');
    return;
  }

  const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  db.prepare(`
    INSERT INTO clients (email, password_hash, company_name, role, status, trades)
    VALUES (?, ?, 'Ocotillio Admin', 'admin', 'active', '["electrical","plumbing","hvac"]')
  `).run(ADMIN_EMAIL, hash);

  console.log(`[seed] Admin account created: ${ADMIN_EMAIL}`);
}

module.exports = seedAdmin;
