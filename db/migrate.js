const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

function migrate(dbPath) {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
  db.exec(schema);

  // Add new columns if they don't exist (safe to run repeatedly)
  try { db.exec("ALTER TABLE clients ADD COLUMN admin_notes TEXT"); } catch {}
  try { db.exec("ALTER TABLE clients ADD COLUMN client_campaign_ids TEXT NOT NULL DEFAULT '[]'"); } catch {}
  try { db.exec("ALTER TABLE clients ADD COLUMN email_template_option TEXT NOT NULL DEFAULT 'suggested'"); } catch {}
  try { db.exec("ALTER TABLE clients ADD COLUMN email_template_body TEXT"); } catch {}
  try { db.exec("ALTER TABLE permits ADD COLUMN approved INTEGER NOT NULL DEFAULT 0"); } catch {}

  console.log('[migrate] Schema applied successfully');
  return db;
}

// Run standalone if called directly
if (require.main === module) {
  require('dotenv').config();
  const dbPath = process.env.DB_PATH || path.join(__dirname, 'ocotillio.db');
  const db = migrate(dbPath);
  db.close();
  console.log('[migrate] Done');
}

module.exports = migrate;
