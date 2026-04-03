-- Ocotillio.io Database Schema

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  company_name TEXT,
  status TEXT NOT NULL DEFAULT 'trial' CHECK(status IN ('active', 'suspended', 'trial', 'cancelled')),
  monthly_rate INTEGER DEFAULT 0,
  trades TEXT NOT NULL DEFAULT '[]',
  territory_geojson TEXT,
  review_window_enabled INTEGER NOT NULL DEFAULT 0,
  weekly_lead_cap INTEGER NOT NULL DEFAULT 50,
  scoring_weights TEXT NOT NULL DEFAULT '{"value":5,"recency":3,"proximity":2}',
  outreach_paused INTEGER NOT NULL DEFAULT 0,
  outreach_send_days TEXT NOT NULL DEFAULT '["monday","tuesday","wednesday","thursday","friday"]',
  outreach_send_hour INTEGER NOT NULL DEFAULT 8,
  suppression_list TEXT NOT NULL DEFAULT '[]',
  role TEXT NOT NULL DEFAULT 'client' CHECK(role IN ('admin', 'client')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  amount_cents INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  paid_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'overdue')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS permits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  source TEXT NOT NULL DEFAULT 'austin_portal',
  permit_number TEXT,
  address TEXT,
  trade TEXT NOT NULL CHECK(trade IN ('electrical', 'plumbing', 'hvac')),
  permit_type TEXT,
  description TEXT,
  permit_value INTEGER,
  issued_date TEXT,
  contractor_name TEXT,
  has_contact_info INTEGER NOT NULL DEFAULT 0,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new', 'enriched', 'queued', 'sent', 'replied', 'rejected', 'failed')),
  score REAL,
  review_expires_at TEXT,
  scraped_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaign_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  permit_id INTEGER NOT NULL REFERENCES permits(id),
  instantly_lead_id TEXT,
  pushed_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'pushed' CHECK(status IN ('pushed', 'failed', 'retrying')),
  error_message TEXT
);

CREATE TABLE IF NOT EXISTS scraper_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL,
  source TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  permits_found INTEGER DEFAULT 0,
  permits_saved INTEGER DEFAULT 0,
  errors TEXT
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_permits_client_trade ON permits(client_id, trade);
CREATE INDEX IF NOT EXISTS idx_permits_status ON permits(status);
CREATE INDEX IF NOT EXISTS idx_permits_source ON permits(source);
CREATE INDEX IF NOT EXISTS idx_permits_client_status ON permits(client_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_campaign_logs_client ON campaign_logs(client_id);
CREATE INDEX IF NOT EXISTS idx_campaign_logs_permit ON campaign_logs(permit_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_permits_number_source ON permits(permit_number, source, client_id);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  generated_at TEXT NOT NULL DEFAULT (datetime('now')),
  file_path TEXT NOT NULL,
  week_of TEXT NOT NULL,
  emailed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_reports_client ON reports(client_id);
