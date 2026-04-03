import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { apiGet, apiPatch } from '../../api';
import { colors } from '../../theme';
import MetricCard from '../../components/MetricCard';
import StatusBadge from '../../components/StatusBadge';

export default function AdminClients() {
  const [summary, setSummary] = useState(null);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [tradeFilter, setTradeFilter] = useState('all');
  const [editingRate, setEditingRate] = useState(null);
  const [rateValue, setRateValue] = useState('');

  useEffect(() => {
    Promise.all([
      apiGet('/admin/dashboard'),
      apiGet('/admin/clients'),
    ]).then(([sum, cls]) => {
      setSummary(sum);
      setClients(cls);
    }).finally(() => setLoading(false));
  }, []);

  const filtered = clients.filter(c => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (tradeFilter !== 'all' && !c.trades.includes(tradeFilter)) return false;
    return true;
  });

  async function handleStatusChange(clientId, newStatus) {
    await apiPatch(`/admin/clients/${clientId}`, { status: newStatus });
    setClients(prev => prev.map(c => c.id === clientId ? { ...c, status: newStatus } : c));
  }

  async function handleSaveRate(clientId) {
    const rate = parseInt(rateValue);
    if (isNaN(rate)) return;
    await apiPatch(`/admin/clients/${clientId}`, { monthly_rate: rate });
    setClients(prev => prev.map(c => c.id === clientId ? { ...c, monthly_rate: rate } : c));
    setEditingRate(null);
  }

  if (loading) return <div style={{ padding: 40, color: colors.enchantedeve }}>Loading...</div>;

  return (
    <div>
      <h1 style={styles.title}>Clients Overview</h1>

      {summary && (
        <div style={styles.summaryRow}>
          <MetricCard label="Active Clients" value={summary.active_clients} accent={colors.cactus} />
          <MetricCard label="Total MRR" value={`$${(summary.total_mrr || 0).toLocaleString()}`} accent={colors.sand} />
          <MetricCard label="Total Permits Scraped" value={(summary.total_permits || 0).toLocaleString()} accent={colors.bloom} />
          <MetricCard label="Total Emails Sent" value={(summary.total_emails || 0).toLocaleString()} accent={colors.enchantedeve} />
        </div>
      )}

      <div style={styles.filters}>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={styles.select}>
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="suspended">Suspended</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select value={tradeFilter} onChange={e => setTradeFilter(e.target.value)} style={styles.select}>
          <option value="all">All Trades</option>
          <option value="electrical">Electrical</option>
          <option value="plumbing">Plumbing</option>
          <option value="hvac">HVAC</option>
        </select>
      </div>

      <div style={styles.card}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Company Name</th>
              <th style={styles.th}>Trades</th>
              <th style={styles.th}>Monthly Rate</th>
              <th style={styles.th}>Status</th>
              <th style={styles.th}>Leads This Month</th>
              <th style={styles.th}>Emails This Month</th>
              <th style={styles.th}>Last Scrape</th>
              <th style={styles.th}>Invoice Status</th>
              <th style={styles.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(c => (
              <tr key={c.id} style={styles.tr}>
                <td style={styles.td}>
                  <Link to={`/admin/clients/${c.id}`} style={{ color: colors.bloom, fontWeight: 600, textDecoration: 'none' }}>
                    {c.company_name}
                  </Link>
                </td>
                <td style={styles.td}>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {c.trades.map(t => (
                      <span key={t} style={styles.tradePill}>{t}</span>
                    ))}
                  </div>
                </td>
                <td style={styles.td}>
                  {editingRate === c.id ? (
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input
                        type="number"
                        value={rateValue}
                        onChange={e => setRateValue(e.target.value)}
                        style={styles.rateInput}
                        autoFocus
                      />
                      <button onClick={() => handleSaveRate(c.id)} style={styles.smallBtn}>Save</button>
                      <button onClick={() => setEditingRate(null)} style={{ ...styles.smallBtn, background: colors.gray }}>X</button>
                    </div>
                  ) : (
                    <span>${c.monthly_rate?.toLocaleString()}</span>
                  )}
                </td>
                <td style={styles.td}><StatusBadge status={c.status} /></td>
                <td style={styles.td}>{c.stats?.leads_this_month ?? 0}</td>
                <td style={styles.td}>{c.stats?.emails_this_month ?? 0}</td>
                <td style={styles.td}>
                  {c.stats?.last_scrape
                    ? new Date(c.stats.last_scrape).toLocaleDateString()
                    : 'Never'}
                </td>
                <td style={styles.td}>
                  {c.stats?.latest_invoice_status
                    ? <StatusBadge status={c.stats.latest_invoice_status} />
                    : <span style={{ color: colors.gray }}>None</span>}
                </td>
                <td style={styles.td}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Link to={`/admin/clients/${c.id}`} style={styles.actionBtn}>View</Link>
                    {c.status === 'active' || c.status === 'trial' ? (
                      <button onClick={() => handleStatusChange(c.id, 'suspended')} style={{ ...styles.actionBtn, background: colors.mutedred, color: colors.white, border: 'none', cursor: 'pointer' }}>Suspend</button>
                    ) : c.status === 'suspended' ? (
                      <button onClick={() => handleStatusChange(c.id, 'active')} style={{ ...styles.actionBtn, background: colors.cactus, color: colors.white, border: 'none', cursor: 'pointer' }}>Reactivate</button>
                    ) : null}
                    <button onClick={() => { setEditingRate(c.id); setRateValue(String(c.monthly_rate || 0)); }} style={{ ...styles.actionBtn, border: 'none', cursor: 'pointer' }}>Edit Rate</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div style={{ padding: 24, textAlign: 'center', color: colors.gray }}>No clients match the filters.</div>
        )}
      </div>
    </div>
  );
}

const styles = {
  title: { fontSize: 24, fontWeight: 700, color: colors.bark, marginBottom: 20 },
  summaryRow: { display: 'flex', gap: 16, marginBottom: 24 },
  filters: { display: 'flex', gap: 12, marginBottom: 16 },
  select: {
    padding: '8px 12px', borderRadius: 6, border: '1px solid #ddd',
    fontSize: 13, color: colors.bark, background: colors.white,
  },
  card: {
    background: colors.white, borderRadius: 10, padding: 0,
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)', overflow: 'auto',
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: {
    textAlign: 'left', padding: '12px 14px', fontWeight: 600, fontSize: 11,
    textTransform: 'uppercase', color: colors.enchantedeve,
    borderBottom: `1px solid ${colors.trimwhite}`,
  },
  tr: { borderBottom: `1px solid ${colors.trimwhite}` },
  td: { padding: '10px 14px', verticalAlign: 'middle' },
  tradePill: {
    display: 'inline-block', background: colors.trimwhite, color: colors.bark,
    fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10,
    textTransform: 'capitalize',
  },
  actionBtn: {
    display: 'inline-block', padding: '4px 10px', borderRadius: 4, fontSize: 12,
    fontWeight: 600, textDecoration: 'none', background: colors.trimwhite,
    color: colors.bark,
  },
  rateInput: {
    width: 80, padding: '4px 8px', borderRadius: 4, border: '1px solid #ddd', fontSize: 13,
  },
  smallBtn: {
    padding: '4px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600,
    background: colors.cactus, color: colors.white, border: 'none', cursor: 'pointer',
  },
};
