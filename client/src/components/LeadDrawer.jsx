import { useState, useEffect } from 'react';
import { apiGet } from '../api';
import StatusBadge from './StatusBadge';
import { colors } from '../theme';

export default function LeadDrawer({ leadId, onClose }) {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leadId) return;
    setLoading(true);
    apiGet(`/leads/${leadId}`).then(setLead).finally(() => setLoading(false));
  }, [leadId]);

  if (!leadId) return null;

  return (
    <>
      <div onClick={onClose} style={styles.overlay} />
      <div style={styles.drawer}>
        <div style={styles.header}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Lead Details</h3>
          <button onClick={onClose} style={styles.closeBtn}>&times;</button>
        </div>

        {loading ? (
          <div style={{ padding: 24, color: colors.gray }}>Loading...</div>
        ) : lead ? (
          <div style={styles.body}>
            <Field label="Address" value={lead.address} />
            <Field label="Trade" value={lead.trade} />
            <Field label="Permit #" value={lead.permit_number} />
            <Field label="Permit Type" value={lead.permit_type} />
            <Field label="Description" value={lead.description} />
            <Field label="Permit Value" value={lead.permit_value ? `$${Number(lead.permit_value).toLocaleString()}` : 'N/A'} color={colors.cactus} />
            <Field label="Est. Referral" value={calcReferral(lead.permit_value)} color={colors.cactus} />
            <Field label="Status" value={<StatusBadge status={lead.status} />} />
            <Field label="Contractor" value={lead.contractor_name || 'N/A'} />

            {lead.has_contact_info ? (
              <>
                <div style={styles.sectionTitle}>Contact Info</div>
                <Field label="Name" value={lead.contact_name} />
                <Field label="Email" value={lead.contact_email} />
                <Field label="Phone" value={lead.contact_phone || 'N/A'} />
              </>
            ) : (
              <div style={{ ...styles.sectionTitle, color: colors.gray }}>No contact info found</div>
            )}

            {lead.score_breakdown && (
              <>
                <div style={styles.sectionTitle}>Score Breakdown</div>
                <ScoreRow label="Job Value" data={lead.score_breakdown.value} />
                <ScoreRow label="Recency" data={lead.score_breakdown.recency} />
                <ScoreRow label="Proximity" data={lead.score_breakdown.proximity} />
                <Field label="Total Score" value={lead.score || 0} color={colors.bloom} />
              </>
            )}

            <Field label="Source" value={lead.source?.replace('_', ' ') || 'N/A'} />
            <Field label="Scraped" value={lead.scraped_at ? new Date(lead.scraped_at).toLocaleString() : 'N/A'} />
          </div>
        ) : (
          <div style={{ padding: 24, color: colors.mutedred }}>Lead not found</div>
        )}
      </div>
    </>
  );
}

function Field({ label, value, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f3f4f6' }}>
      <span style={{ fontSize: 13, color: colors.enchantedeve }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 500, color: color || colors.bark, textAlign: 'right', maxWidth: '60%' }}>{value}</span>
    </div>
  );
}

function ScoreRow({ label, data }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}>
      <span style={{ color: colors.enchantedeve }}>{label}</span>
      <span>{data.score} x {data.weight} = <strong>{data.weighted}</strong></span>
    </div>
  );
}

function calcReferral(value) {
  if (!value) return 'N/A';
  let rate;
  if (value < 10000) rate = 0.10;
  else if (value < 50000) rate = 0.07;
  else if (value < 100000) rate = 0.05;
  else rate = 0.03;
  return `$${Math.round(value * rate).toLocaleString()}`;
}

const styles = {
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.25)',
    zIndex: 99,
  },
  drawer: {
    position: 'fixed',
    right: 0,
    top: 0,
    width: 380,
    height: '100vh',
    background: colors.white,
    zIndex: 100,
    boxShadow: '-4px 0 20px rgba(0,0,0,0.1)',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px 20px',
    borderBottom: '1px solid #e5e7eb',
  },
  closeBtn: {
    background: 'none',
    fontSize: 22,
    color: colors.gray,
    padding: '0 4px',
  },
  body: {
    padding: '16px 20px',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 700,
    textTransform: 'uppercase',
    color: colors.bark,
    marginTop: 16,
    marginBottom: 4,
  },
};
