/**
 * Email template resolution for outreach.
 * Resolves the correct email intro for a given client and permit.
 */

const SUGGESTED_TEMPLATE =
  'Hi {{first_name}}, I came across the {{permit_type}} permit filed for {{address}} and wanted to reach out. ' +
  'We work with licensed {{trade}} contractors in Austin and connect them with GC opportunities on active commercial jobs — ' +
  'no upfront cost, just a referral fee if you land the work. Would you be open to a quick conversation about what we\'re seeing in your area?';

const REQUIRED_VARS = ['{{address}}', '{{trade}}', '{{company_name}}', '{{permit_type}}'];

/**
 * Resolve the email intro text for a permit + client combination.
 * @param {Object} client - Client row from DB
 * @param {Object} permit - Permit row from DB
 * @returns {{ text: string, warning: string|null }}
 */
function resolveTemplate(client, permit) {
  const firstName = parseFirstName(permit.contact_name);
  const vars = {
    '{{first_name}}': firstName,
    '{{address}}': permit.address || '',
    '{{trade}}': permit.trade || '',
    '{{company_name}}': client.company_name || '',
    '{{permit_type}}': permit.permit_type || '',
  };

  const option = client.email_template_option || 'suggested';
  let warning = null;

  if (option === 'suggested') {
    return { text: enforceWordLimit(replaceVars(SUGGESTED_TEMPLATE, vars)), warning: null };
  }

  if (option === 'template' && client.email_template_body) {
    return { text: enforceWordLimit(replaceVars(client.email_template_body, vars)), warning: null };
  }

  if (option === 'custom' && client.email_template_body) {
    const missing = REQUIRED_VARS.filter(v => !client.email_template_body.includes(v));
    if (missing.length > 0) {
      warning = `Custom template missing variables: ${missing.join(', ')}. Falling back to suggested template.`;
      return { text: enforceWordLimit(replaceVars(SUGGESTED_TEMPLATE, vars)), warning };
    }
    return { text: enforceWordLimit(replaceVars(client.email_template_body, vars)), warning: null };
  }

  // Fallback: no body provided or unknown option
  return { text: enforceWordLimit(replaceVars(SUGGESTED_TEMPLATE, vars)), warning: null };
}

function replaceVars(template, vars) {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.split(key).join(value);
  }
  return result;
}

function parseFirstName(contactName) {
  if (!contactName) return 'there';
  const parts = contactName.trim().split(/\s+/);
  return parts[0] || 'there';
}

function enforceWordLimit(text, limit = 120) {
  const words = text.split(/\s+/);
  if (words.length <= limit) return text;

  // Truncate at sentence boundary within limit
  const truncated = words.slice(0, limit).join(' ');
  const lastSentenceEnd = Math.max(
    truncated.lastIndexOf('.'),
    truncated.lastIndexOf('?'),
    truncated.lastIndexOf('!')
  );

  if (lastSentenceEnd > truncated.length * 0.5) {
    return truncated.slice(0, lastSentenceEnd + 1) + '...';
  }
  return truncated + '...';
}

module.exports = { resolveTemplate };
