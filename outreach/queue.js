/**
 * Outreach queue worker.
 * Runs every 15 minutes via node-cron. For each active, non-paused client:
 * - Queries enriched permits with contact emails up to weekly quota
 * - Checks suppression list
 * - Manages review window logic
 * - Pushes to Instantly when ready
 */

const { resolveTemplate } = require('./template');
const { pushWithRetry } = require('./instantly_push');

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * Run the outreach queue for all active clients.
 * @param {Object} db - better-sqlite3 instance
 */
async function runOutreachQueue(db) {
  console.log('[outreach] Starting queue run');

  const clients = db.prepare(
    "SELECT * FROM clients WHERE status = 'active' AND outreach_paused = 0 AND role = 'client'"
  ).all();

  for (const client of clients) {
    try {
      await processClient(db, client);
    } catch (err) {
      console.error(`[outreach] Error processing client ${client.id}:`, err.message);
    }
  }

  console.log('[outreach] Queue run complete');
}

async function processClient(db, client) {
  const now = new Date();
  const sendDays = safeParse(client.outreach_send_days, ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
  const sendHour = client.outreach_send_hour ?? 8;
  const currentDay = DAY_NAMES[now.getDay()];
  const currentHour = now.getHours();
  const canSendNow = sendDays.includes(currentDay) && currentHour >= sendHour;

  // 1. Handle expired review windows — auto-send
  await handleExpiredReviews(db, client, canSendNow);

  // 2. Handle approved leads (review_window + approved) — push immediately
  await handleApprovedLeads(db, client, canSendNow);

  // 3. Process new enriched leads
  await processNewLeads(db, client, canSendNow);
}

async function handleExpiredReviews(db, client, canSendNow) {
  const now = new Date().toISOString();
  const expired = db.prepare(
    `SELECT * FROM permits
     WHERE client_id = ? AND status = 'queued' AND approved = 0
       AND review_expires_at IS NOT NULL AND review_expires_at < ?`
  ).all(client.id, now);

  for (const permit of expired) {
    if (canSendNow) {
      const { text, warning } = resolveTemplate(client, permit);
      if (warning) console.warn(`[outreach] Template warning for permit ${permit.id}: ${warning}`);
      await pushWithRetry(db, permit, client, text);
    }
    // If can't send now, leave as queued — will be picked up next cycle
  }
}

async function handleApprovedLeads(db, client, canSendNow) {
  const approved = db.prepare(
    "SELECT * FROM permits WHERE client_id = ? AND status = 'queued' AND approved = 1"
  ).all(client.id);

  for (const permit of approved) {
    if (canSendNow) {
      const { text, warning } = resolveTemplate(client, permit);
      if (warning) console.warn(`[outreach] Template warning for permit ${permit.id}: ${warning}`);
      await pushWithRetry(db, permit, client, text);
    }
  }
}

async function processNewLeads(db, client, canSendNow) {
  const weeklyQuota = client.weekly_lead_cap || 50;
  const sentThisWeek = getSentThisWeek(db, client.id);
  const remaining = Math.max(0, weeklyQuota - sentThisWeek);

  if (remaining === 0) return;

  const leads = db.prepare(
    `SELECT * FROM permits
     WHERE status = 'enriched' AND contact_email IS NOT NULL AND client_id = ?
     ORDER BY score DESC
     LIMIT ?`
  ).all(client.id, remaining);

  const suppressionList = safeParse(client.suppression_list, []);

  for (const permit of leads) {
    // Check suppression
    if (isSuppressed(permit.contractor_name, suppressionList)) {
      db.prepare("UPDATE permits SET status = 'rejected' WHERE id = ?").run(permit.id);
      continue;
    }

    const reviewEnabled = client.review_window_enabled === 1;

    if (!reviewEnabled) {
      // No review — send immediately if within send window
      if (canSendNow) {
        db.prepare("UPDATE permits SET status = 'queued' WHERE id = ?").run(permit.id);
        const { text, warning } = resolveTemplate(client, permit);
        if (warning) console.warn(`[outreach] Template warning for permit ${permit.id}: ${warning}`);
        await pushWithRetry(db, permit, client, text);
      } else {
        db.prepare("UPDATE permits SET status = 'queued' WHERE id = ?").run(permit.id);
      }
    } else {
      // Review window enabled — set queued + review expiry
      const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
      db.prepare(
        "UPDATE permits SET status = 'queued', review_expires_at = ? WHERE id = ?"
      ).run(expiresAt, permit.id);
    }
  }
}

function getSentThisWeek(db, clientId) {
  // Get start of current calendar week (Monday)
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 6 : day - 1; // Monday = 0 offset
  const monday = new Date(now);
  monday.setDate(now.getDate() - diff);
  monday.setHours(0, 0, 0, 0);

  const count = db.prepare(
    `SELECT COUNT(*) as count FROM permits
     WHERE client_id = ? AND status IN ('sent', 'queued') AND scraped_at >= ?`
  ).get(clientId, monday.toISOString());

  return count.count;
}

/**
 * Fuzzy match contractor name against suppression list.
 * Uses token-match: if 70%+ of tokens match, it's suppressed.
 */
function isSuppressed(contractorName, suppressionList) {
  if (!contractorName || suppressionList.length === 0) return false;

  const nameTokens = tokenize(contractorName);

  for (const entry of suppressionList) {
    const entryTokens = tokenize(entry);
    if (entryTokens.length === 0) continue;

    const matches = entryTokens.filter(t => nameTokens.includes(t)).length;
    const similarity = matches / Math.max(entryTokens.length, nameTokens.length);

    if (similarity >= 0.7) return true;
  }

  return false;
}

function tokenize(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(t => t.length > 1);
}

function safeParse(json, fallback) {
  if (!json) return fallback;
  try {
    return JSON.parse(json);
  } catch {
    return fallback;
  }
}

module.exports = { runOutreachQueue };
