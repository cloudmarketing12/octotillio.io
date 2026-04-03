import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiPatch } from '../api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import { colors } from '../theme';

export default function Dashboard() {
  const { user, refreshUser } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet('/dashboard/summary').then(setData).finally(() => setLoading(false));
  }, []);

  function getGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  async function handleResume() {
    await apiPatch('/client/me/settings', { outreach_paused: false });
    await refreshUser();
    const fresh = await apiGet('/dashboard/summary');
    setData(fresh);
  }

  if (loading) return <div style={{ color: colors.gray, padding: 40 }}>Loading dashboard...</div>;
  if (!data) return null;

  const { metrics, funnel, recent_leads } = data;

  return (
    <div>
      {data.outreach_paused && (
        <div style={styles.pauseBanner}>
          <span>Your outreach is paused. Leads are still being collected.</span>
          <button onClick={handleResume} style={styles.resumeBtn}>Resume</button>
        </div>
      )}

      <h1 style={styles.greeting}>{getGreeting()}, {user?.company_name}</h1>

      <div style={styles.cardRow}>
        <MetricCard label="New Permits (Today)" value={metrics.new_today} accent={colors.bloom} />
        <MetricCard label="Leads Enriched" value={metrics.enriched} accent={colors.bark} />
        <MetricCard label="Emails Sent" value={metrics.emails_sent} accent={colors.bark} />
        <MetricCard label="Replies Received" value={metrics.replies} accent={colors.cactus} />
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>Pipeline Funnel</h2>
        <FunnelBar funnel={funnel} />
      </div>

      <div style={styles.section}>
        <h2 style={styles.sectionTitle}>Recent Leads</h2>
        <div style={{ background: colors.white, borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
          <table>
            <thead>
              <tr>
                <th>Address</th>
                <th>Trade</th>
                <th>Permit Value</th>
                <th>Est. Referral</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {recent_leads.map(lead => (
                <tr key={lead.id}>
                  <td style={{ fontWeight: 500 }}>{lead.address}</td>
                  <td><span style={styles.tradePill}>{lead.trade}</span></td>
                  <td>${Number(lead.permit_value || 0).toLocaleString()}</td>
                  <td style={{ color: colors.cactus, fontWeight: 600 }}>{calcReferral(lead.permit_value)}</td>
                  <td>
                    <StatusBadge status={lead.status} />
                    {data.review_window_enabled && lead.status === 'queued' && lead.review_expires_at && (
                      <span style={styles.reviewTag}>Review by {new Date(lead.review_expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    )}
                  </td>
                  <td style={{ color: colors.gray, fontSize: 13 }}>{lead.scraped_at ? new Date(lead.scraped_at).toLocaleDateString() : ''}</td>
                </tr>
              ))}
              {recent_leads.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: colors.gray, padding: 24 }}>No leads yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FunnelBar({ funnel }) {
  const stages = [
    { label: 'Permits Scraped', count: funnel.scraped, color: colors.bloom },
    { label: 'Enriched', count: funnel.enriched, color: colors.georgiaclay },
    { label: 'Emailed', count: funnel.emailed, color: colors.enchantedeve },
    { label: 'Replied', count: funnel.replied, color: colors.cactus },
  ];
  const max = Math.max(funnel.scraped, 1);

  return (
    <div style={{ background: colors.white, borderRadius: 10, padding: 24, boxShadow: '0 1px 3px rgba(0,0,0,0.06)' }}>
      {stages.map((s, i) => {
        const prev = i > 0 ? stages[i - 1].count : null;
        const pct = prev && prev > 0 ? Math.round((s.count / prev) * 100) : null;
        return (
          <div key={s.label} style={{ marginBottom: i < stages.length - 1 ? 12 : 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{s.label}</span>
              <span style={{ fontSize: 13, color: colors.enchantedeve }}>
                {s.count}{pct !== null ? ` (${pct}%)` : ''}
              </span>
            </div>
            <div style={{ background: '#f3f4f6', borderRadius: 4, height: 20, overflow: 'hidden' }}>
              <div style={{
                width: `${Math.max((s.count / max) * 100, s.count > 0 ? 2 : 0)}%`,
                height: '100%',
                background: s.color,
                borderRadius: 4,
                transition: 'width 0.5s',
              }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function calcReferral(value) {
  if (!value) return '$0';
  let rate;
  if (value < 10000) rate = 0.10;
  else if (value < 50000) rate = 0.07;
  else if (value < 100000) rate = 0.05;
  else rate = 0.03;
  return `$${Math.round(value * rate).toLocaleString()}`;
}

const styles = {
  greeting: {
    fontSize: 22,
    fontWeight: 600,
    color: colors.bark,
    marginBottom: 24,
  },
  cardRow: {
    display: 'flex',
    gap: 16,
    marginBottom: 28,
    flexWrap: 'wrap',
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: colors.bark,
    marginBottom: 12,
  },
  tradePill: {
    background: colors.bloom,
    color: colors.white,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 10,
    textTransform: 'capitalize',
  },
  reviewTag: {
    marginLeft: 6,
    fontSize: 11,
    color: colors.amber,
    fontWeight: 600,
  },
  pauseBanner: {
    background: '#FEF3C7',
    border: `1px solid ${colors.amber}`,
    color: '#92400E',
    padding: '12px 20px',
    borderRadius: 8,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    fontSize: 14,
    fontWeight: 500,
  },
  resumeBtn: {
    background: colors.bloom,
    color: colors.white,
    padding: '6px 16px',
    borderRadius: 6,
    fontSize: 13,
    fontWeight: 600,
  },
};
