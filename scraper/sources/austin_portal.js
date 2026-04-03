const { chromium } = require('playwright');
const booleanPointInPolygon = require('@turf/boolean-point-in-polygon').default;
const { point } = require('@turf/helpers');

const PORTAL_URL = 'https://abc.austintexas.gov/citizenportal/app/public-search';
const MIN_PERMIT_VALUE = 25000;
const PARALLEL_CONTEXTS = 4;
const HEARTBEAT_INTERVAL = 45000;

const CATEGORY_MAP = {
  'electrical': 'electrical',
  'low voltage': 'electrical',
  'signs': 'electrical',
  'plumbing': 'plumbing',
  'mechanical (water)': 'plumbing',
  'mechanical': 'hvac',
  'hvac': 'hvac',
  'mechanical/hvac': 'hvac',
};

const EXCLUSION_KEYWORDS = [
  'express', 'repair', 'like-for-like', 'fence',
  'pool deck', 'window replacement', 'foundation repair',
];

const COMMERCIAL_SUBTYPES = ['C-1000', 'C-1001', 'C-1002', 'C-323', 'C-324'];

function mapCategory(portalCategory) {
  if (!portalCategory) return null;
  const lower = portalCategory.toLowerCase().trim();
  for (const [key, trade] of Object.entries(CATEGORY_MAP)) {
    if (lower.includes(key)) return trade;
  }
  return null;
}

function shouldExclude(description) {
  if (!description) return false;
  const lower = description.toLowerCase();
  return EXCLUSION_KEYWORDS.some(kw => lower.includes(kw));
}

function isCommercial(permitType) {
  if (!permitType) return false;
  return COMMERCIAL_SUBTYPES.some(code => permitType.includes(code));
}

function isWithinTerritory(address, territoryGeojson) {
  // In a full implementation, we'd geocode the address first.
  // For now, if territory is set but we can't geocode, we include the permit
  // and rely on scoring proximity to deprioritize it.
  if (!territoryGeojson || !address) return true;
  // Placeholder: geocoding integration needed for production
  return true;
}

async function scrapePermitDetail(page, permitUrl) {
  try {
    await page.goto(permitUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    const data = await page.evaluate(() => {
      const getText = (label) => {
        const el = [...document.querySelectorAll('td, th, label, span')]
          .find(e => e.textContent.trim().toLowerCase().includes(label.toLowerCase()));
        if (!el) return null;
        const next = el.nextElementSibling || el.parentElement?.nextElementSibling;
        return next ? next.textContent.trim() : null;
      };

      return {
        permit_number: getText('permit number') || getText('case number'),
        address: getText('address') || getText('location'),
        permit_type: getText('permit type') || getText('type'),
        description: getText('description') || getText('work description'),
        permit_value: getText('valuation') || getText('value') || getText('estimated value'),
        issued_date: getText('issued date') || getText('issue date'),
        contractor_name: getText('contractor') || getText('applicant'),
        contact_name: getText('contact name') || getText('contact'),
        contact_email: getText('email'),
        contact_phone: getText('phone'),
      };
    });

    return data;
  } catch (err) {
    console.error(`[austin_portal] Error scraping detail: ${err.message}`);
    return null;
  }
}

async function searchPermits(page, heartbeatHandle) {
  const results = [];

  try {
    await page.goto(PORTAL_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Wait for search form
    await page.waitForSelector('input, select, form', { timeout: 15000 }).catch(() => {});

    // Set date range to last 24 hours
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const today = new Date();
    const fmt = (d) => `${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getDate().toString().padStart(2, '0')}/${d.getFullYear()}`;

    // Try to fill date fields (the portal UI may vary)
    const dateFromInput = await page.$('input[name*="date" i], input[name*="from" i], input[placeholder*="date" i]');
    if (dateFromInput) {
      await dateFromInput.fill(fmt(yesterday));
    }

    const dateToInput = await page.$('input[name*="to" i], input[name*="end" i]');
    if (dateToInput) {
      await dateToInput.fill(fmt(today));
    }

    // Submit search
    const searchBtn = await page.$('button[type="submit"], input[type="submit"], button:has-text("Search")');
    if (searchBtn) {
      await searchBtn.click();
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(3000);
    }

    // Collect result links
    const links = await page.$$eval('a[href*="permit"], a[href*="case"], a[href*="detail"]', (anchors) =>
      anchors.map(a => ({ href: a.href, text: a.textContent.trim() }))
    );

    for (const link of links) {
      if (link.href) {
        results.push(link.href);
      }
    }
  } catch (err) {
    console.error(`[austin_portal] Search error: ${err.message}`);
  }

  return results;
}

async function run(db, clientId, trades, territory) {
  const startedAt = new Date().toISOString();
  let permitCount = 0;
  let savedCount = 0;
  let errors = [];

  console.log(`[austin_portal] Starting scrape for client ${clientId}, trades: ${trades.join(', ')}`);

  let browser;
  try {
    browser = await chromium.launch({ headless: true });

    // Create parallel contexts
    const contexts = await Promise.all(
      Array.from({ length: PARALLEL_CONTEXTS }, () => browser.newContext())
    );
    const pages = await Promise.all(contexts.map(ctx => ctx.newPage()));

    // Session heartbeat — ping portal to keep session alive
    const heartbeatHandle = setInterval(async () => {
      try {
        const ctx = await browser.newContext();
        const pg = await ctx.newPage();
        await pg.goto(PORTAL_URL, { timeout: 10000 }).catch(() => {});
        await pg.close();
        await ctx.close();
      } catch (_) {}
    }, HEARTBEAT_INTERVAL);

    // Search for permits on the first page
    const permitUrls = await searchPermits(pages[0], heartbeatHandle);
    permitCount = permitUrls.length;
    console.log(`[austin_portal] Found ${permitCount} permit URLs`);

    // Split URLs across parallel pages for detail scraping
    const chunks = Array.from({ length: PARALLEL_CONTEXTS }, () => []);
    permitUrls.forEach((url, i) => chunks[i % PARALLEL_CONTEXTS].push(url));

    const allPermits = [];
    await Promise.all(
      chunks.map(async (chunk, idx) => {
        for (const url of chunk) {
          const data = await scrapePermitDetail(pages[idx], url);
          if (data) allPermits.push(data);
        }
      })
    );

    clearInterval(heartbeatHandle);

    // Process and save permits
    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO permits
        (client_id, source, permit_number, address, trade, permit_type, description,
         permit_value, issued_date, contractor_name, has_contact_info,
         contact_name, contact_email, contact_phone, status, review_expires_at)
      VALUES (?, 'austin_portal', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)
    `);

    const reviewWindow = db.prepare('SELECT review_window_enabled FROM clients WHERE id = ?').get(clientId);

    for (const permit of allPermits) {
      // Parse permit value
      const rawValue = permit.permit_value
        ? parseInt(permit.permit_value.replace(/[$,]/g, ''), 10)
        : 0;

      if (rawValue < MIN_PERMIT_VALUE) continue;

      // Map category to trade
      const trade = mapCategory(permit.permit_type);
      if (!trade) continue;

      // Trade isolation — only save if client has this trade
      if (!trades.includes(trade)) continue;

      // Exclusion filter
      if (shouldExclude(permit.description)) continue;

      // Territory filter
      if (!isWithinTerritory(permit.address, territory)) continue;

      const hasContact = !!(permit.contact_email || permit.contact_phone);

      // Review window expiry (24 hours from now if enabled)
      let reviewExpiry = null;
      if (reviewWindow && reviewWindow.review_window_enabled) {
        reviewExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      }

      try {
        insertStmt.run(
          clientId,
          permit.permit_number,
          permit.address,
          trade,
          permit.permit_type,
          permit.description,
          rawValue,
          permit.issued_date,
          permit.contractor_name,
          hasContact ? 1 : 0,
          permit.contact_name || null,
          permit.contact_email || null,
          permit.contact_phone || null,
          reviewExpiry
        );
        savedCount++;
      } catch (err) {
        errors.push(`Insert error for ${permit.permit_number}: ${err.message}`);
      }
    }

    // Cleanup
    await Promise.all(contexts.map(ctx => ctx.close()));
    await browser.close();
  } catch (err) {
    errors.push(err.message);
    console.error(`[austin_portal] Fatal error: ${err.message}`);
    if (browser) await browser.close().catch(() => {});
  }

  // Log scraper run
  db.prepare(`
    INSERT INTO scraper_runs (client_id, source, started_at, completed_at, permits_found, permits_saved, errors)
    VALUES (?, 'austin_portal', ?, ?, ?, ?, ?)
  `).run(clientId, startedAt, new Date().toISOString(), permitCount, savedCount, errors.length ? JSON.stringify(errors) : null);

  console.log(`[austin_portal] Client ${clientId}: found=${permitCount}, saved=${savedCount}, errors=${errors.length}`);
}

module.exports = {
  name: 'austin_portal',
  run,
};
