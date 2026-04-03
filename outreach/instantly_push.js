/**
 * Instantly V2 lead push module.
 * Pushes a single permit lead to the correct Instantly campaign.
 */

const CAMPAIGN_MAP = {
  electrical: 'INSTANTLY_CAMPAIGN_ELECTRICAL',
  plumbing: 'INSTANTLY_CAMPAIGN_PLUMBING',
  hvac: 'INSTANTLY_CAMPAIGN_HVAC',
};

/**
 * Push a lead to Instantly V2 API.
 * @param {Object} db - better-sqlite3 instance
 * @param {Object} permit - Permit row
 * @param {Object} client - Client row
 * @param {string} emailIntro - Resolved email intro text
 * @returns {Promise<{ success: boolean, instantly_lead_id?: string, error?: string }>}
 */
async function pushToInstantly(db, permit, client, emailIntro) {
  const campaignEnv = CAMPAIGN_MAP[permit.trade];
  const campaignId = process.env[campaignEnv];

  if (!campaignId) {
    return { success: false, error: `No campaign configured for trade: ${permit.trade}` };
  }

  const apiKey = process.env.INSTANTLY_API_KEY;
  if (!apiKey) {
    return { success: false, error: 'INSTANTLY_API_KEY not configured' };
  }

  const { firstName, lastName } = parseName(permit.contact_name);
  const permitValue = permit.permit_value
    ? `$${permit.permit_value.toLocaleString('en-US')}`
    : 'N/A';

  const body = {
    campaign_id: campaignId,
    email: permit.contact_email,
    first_name: firstName,
    last_name: lastName,
    company_name: permit.contractor_name || '',
    custom_variables: {
      permit_address: permit.address || '',
      permit_type: permit.permit_type || '',
      permit_value: permitValue,
      trade: permit.trade,
      client_company: client.company_name || '',
      permit_intro: emailIntro,
      referral_pitch: 'We only collect a referral fee if you land the job — no upfront cost.',
    },
  };

  try {
    const res = await fetch('https://api.instantly.ai/api/v2/leads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Instantly API ${res.status}: ${text}`);
    }

    const data = await res.json();
    const leadId = data.id || data.lead_id || null;

    // Log success
    db.prepare(
      `INSERT INTO campaign_logs (client_id, permit_id, instantly_lead_id, status)
       VALUES (?, ?, ?, 'pushed')`
    ).run(client.id, permit.id, leadId);

    // Update permit status
    db.prepare("UPDATE permits SET status = 'sent' WHERE id = ?").run(permit.id);

    return { success: true, instantly_lead_id: leadId };
  } catch (err) {
    // Log failure
    db.prepare(
      `INSERT INTO campaign_logs (client_id, permit_id, status, error_message)
       VALUES (?, ?, 'failed', ?)`
    ).run(client.id, permit.id, err.message);

    return { success: false, error: err.message };
  }
}

/**
 * Push with one retry after 10 minutes on failure.
 */
async function pushWithRetry(db, permit, client, emailIntro) {
  const result = await pushToInstantly(db, permit, client, emailIntro);

  if (result.success) return result;

  console.log(`[instantly] First attempt failed for permit ${permit.id}: ${result.error}. Retrying in 10 minutes.`);

  // Mark as retrying
  db.prepare(
    `UPDATE campaign_logs SET status = 'retrying'
     WHERE permit_id = ? AND status = 'failed'
     ORDER BY id DESC LIMIT 1`
  ).run(permit.id);

  await new Promise(resolve => setTimeout(resolve, 10 * 60 * 1000));

  const retry = await pushToInstantly(db, permit, client, emailIntro);

  if (!retry.success) {
    db.prepare("UPDATE permits SET status = 'failed' WHERE id = ?").run(permit.id);
    console.error(`[instantly] Retry failed for permit ${permit.id}: ${retry.error}`);
  }

  return retry;
}

function parseName(contactName) {
  if (!contactName) return { firstName: '', lastName: '' };
  const parts = contactName.trim().split(/\s+/);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ') || '',
  };
}

module.exports = { pushToInstantly, pushWithRetry };
