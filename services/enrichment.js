const INSTANTLY_BASE = 'https://api.instantly.ai/api/v2';

const LEGAL_SUFFIXES = /\b(LLC|L\.L\.C\.|Inc\.?|Corp\.?|Co\.?|Ltd\.?|DBA|D\.B\.A\.?|Incorporated|Corporation|Company|Limited)\b/gi;
const SPECIAL_CHARS = /[^a-zA-Z0-9\s\-&]/g;

// Common abbreviation expansions for trade companies
const ABBREVIATIONS = {
  'elec': 'Electric',
  'elect': 'Electric',
  'electr': 'Electrical',
  'plbg': 'Plumbing',
  'plmb': 'Plumbing',
  'plumb': 'Plumbing',
  'mech': 'Mechanical',
  'htg': 'Heating',
  'clg': 'Cooling',
  'a/c': 'AC',
  'ac': 'AC',
  'svc': 'Service',
  'svcs': 'Services',
  'constr': 'Construction',
  'const': 'Construction',
  'bldg': 'Building',
  'mgmt': 'Management',
  'grp': 'Group',
  'ent': 'Enterprises',
  'intl': 'International',
};

function cleanCompanyName(raw) {
  if (!raw) return '';
  let name = raw.replace(LEGAL_SUFFIXES, '').trim();
  name = name.replace(SPECIAL_CHARS, ' ').replace(/\s+/g, ' ').trim();

  // Expand abbreviations
  const words = name.split(/\s+/);
  const expanded = words.map(w => {
    const lower = w.toLowerCase();
    return ABBREVIATIONS[lower] || w;
  });

  // Title case
  return expanded
    .map(w => {
      if (w.length <= 2 && w === w.toUpperCase()) return w; // Keep short acronyms like "J&B"
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

function fuzzyMatch(a, b, threshold = 0.7) {
  if (!a || !b) return false;
  const cleanA = a.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanB = b.toLowerCase().replace(/[^a-z0-9]/g, '');

  if (cleanA === cleanB) return true;
  if (cleanA.includes(cleanB) || cleanB.includes(cleanA)) return true;

  // Levenshtein-based similarity
  const len = Math.max(cleanA.length, cleanB.length);
  if (len === 0) return true;
  const dist = levenshtein(cleanA, cleanB);
  return (1 - dist / len) >= threshold;
}

function levenshtein(a, b) {
  const matrix = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      matrix[i][j] = a[i - 1] === b[j - 1]
        ? matrix[i - 1][j - 1]
        : 1 + Math.min(matrix[i - 1][j], matrix[i][j - 1], matrix[i - 1][j - 1]);
    }
  }
  return matrix[a.length][b.length];
}

const SUPER_SEARCH_FLAGS = {
  show_one_lead_per_company: true,
  skip_owned_leads: true,
  skip_rows_without_email: true,
  fully_enriched_profile: true,
};

const TARGET_TITLES = ['Project Manager', 'Operations Manager', 'Owner', 'Principal'];

async function apiCall(method, endpoint, body = null) {
  const apiKey = process.env.INSTANTLY_API_KEY;
  if (!apiKey) throw new Error('INSTANTLY_API_KEY not set');

  const url = `${INSTANTLY_BASE}${endpoint}`;
  const opts = {
    method,
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
  };
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(url, opts);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Instantly API ${res.status}: ${text}`);
  }
  return res.json();
}

async function countLeads(params) {
  const qs = new URLSearchParams(params).toString();
  return apiCall('GET', `/supersearch-enrichment/count-leads-from-supersearch?${qs}`);
}

async function enrichLeads(params) {
  return apiCall('POST', '/supersearch-enrichment/enrich-leads-from-supersearch', {
    ...params,
    ...SUPER_SEARCH_FLAGS,
  });
}

async function routeA(permit) {
  // Person listed on permit — search by name
  const cleanedCompany = cleanCompanyName(permit.contractor_name);
  const params = { name: permit.contact_name, location: 'Texas' };

  const count = await countLeads(params);
  if (!count || count.total === 0) return null;

  const result = await enrichLeads(params);
  if (!result || !result.leads || result.leads.length === 0) return null;

  // Find match where company matches contractor
  const match = result.leads.find(lead =>
    lead.email && fuzzyMatch(lead.company_name, cleanedCompany)
  );

  return match || null;
}

async function routeB(permit) {
  // Company only — search by company name
  const cleanedCompany = cleanCompanyName(permit.contractor_name);
  const params = { company: cleanedCompany, location: 'Texas' };

  const count = await countLeads(params);
  if (!count || count.total === 0) return null;

  const result = await enrichLeads(params);
  if (!result || !result.leads || result.leads.length === 0) return null;

  // Find match with target job title
  const match = result.leads.find(lead =>
    lead.email && TARGET_TITLES.some(title =>
      (lead.title || '').toLowerCase().includes(title.toLowerCase())
    )
  );

  return match || result.leads.find(lead => lead.email) || null;
}

async function routeC(permit) {
  // AI fallback — query by company name
  const cleanedCompany = cleanCompanyName(permit.contractor_name);

  try {
    const result = await enrichLeads({ query: cleanedCompany });
    if (result && result.leads && result.leads.length > 0) {
      return result.leads.find(lead => lead.email) || null;
    }
  } catch (err) {
    console.error(`[enrichment] Route C error: ${err.message}`);
  }

  return null;
}

async function enrichPermit(db, permit) {
  let match = null;

  // Route A: person listed on permit
  if (permit.contact_name) {
    try {
      match = await routeA(permit);
      if (match) {
        console.log(`[enrichment] Route A match for permit ${permit.id}`);
      }
    } catch (err) {
      console.error(`[enrichment] Route A error for permit ${permit.id}: ${err.message}`);
    }
  }

  // Route B: company only
  if (!match && permit.contractor_name) {
    try {
      match = await routeB(permit);
      if (match) {
        console.log(`[enrichment] Route B match for permit ${permit.id}`);
      }
    } catch (err) {
      console.error(`[enrichment] Route B error for permit ${permit.id}: ${err.message}`);
    }
  }

  // Route C: AI fallback
  if (!match) {
    try {
      match = await routeC(permit);
      if (match) {
        console.log(`[enrichment] Route C match for permit ${permit.id}`);
      }
    } catch (err) {
      console.error(`[enrichment] Route C error for permit ${permit.id}: ${err.message}`);
    }
  }

  // Update permit
  if (match && match.email) {
    db.prepare(`
      UPDATE permits
      SET contact_name = ?, contact_email = ?, contact_phone = ?,
          has_contact_info = 1, status = 'enriched'
      WHERE id = ?
    `).run(
      match.name || match.first_name + ' ' + match.last_name || permit.contact_name,
      match.email,
      match.phone || permit.contact_phone,
      permit.id
    );
  } else {
    db.prepare("UPDATE permits SET status = 'enriched' WHERE id = ?").run(permit.id);
  }
}

async function enrichNewPermits(db, clientId) {
  const permits = db.prepare(`
    SELECT * FROM permits
    WHERE client_id = ? AND status = 'new' AND has_contact_info = 0
  `).all(clientId);

  if (permits.length === 0) {
    console.log(`[enrichment] No permits to enrich for client ${clientId}`);
    return;
  }

  console.log(`[enrichment] Enriching ${permits.length} permits for client ${clientId}`);

  for (const permit of permits) {
    try {
      await enrichPermit(db, permit);
      // Rate limit: 200ms between API calls
      await new Promise(r => setTimeout(r, 200));
    } catch (err) {
      console.error(`[enrichment] Failed to enrich permit ${permit.id}: ${err.message}`);
    }
  }
}

module.exports = { enrichNewPermits, cleanCompanyName, fuzzyMatch };
