import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiPatch } from '../api';
import StatusBadge from '../components/StatusBadge';
import LeadDrawer from '../components/LeadDrawer';
import { colors } from '../theme';

export default function Leads() {
  const { user } = useAuth();
  const trades = user?.trades || [];

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);

  // Filters
  const [trade, setTrade] = useState('');
  const [status, setStatus] = useState('');
  const [minValue, setMinValue] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('score');

  const limit = 50;

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page, limit, sort });
    if (trade) params.set('trade', trade);
    if (status) params.set('status', status);
    if (minValue) params.set('min_value', minValue);
    if (search) params.set('search', search);

    const data = await apiGet(`/leads?${params}`);
    setLeads(data.leads);
    setTotal(data.total);
    setLoading(false);
  }, [page, trade, status, minValue, search, sort]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  async function handleApprove(e, id) {
    e.stopPropagation();
    await apiPatch(`/leads/${id}/approve`, {});
    fetchLeads();
  }

  async function handleReject(e, id) {
    e.stopPropagation();
    await apiPatch(`/leads/${id}/reject`, {});
    fetchLeads();
  }

  const totalPages = Math.ceil(total / limit);

  return (
    <div>
      <h1 style={styles.title}>My Leads</h1>

      <div style={styles.filters}>
        <input
          placeholder="Search address..."
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          style={styles.input}
        />
        <select value={trade} onChange={e => { setTrade(e.target.value); setPage(1); }} style={styles.select}>
          <option value="">All Trades</option>
          {trades.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} style={styles.select}>
          <option value="">All Statuses</option>
          {['new', 'enriched', 'queued', 'sent', 'replied', 'rejected'].map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <input
          type="number"
          placeholder="Min value ($)"
          value={minValue}
          onChange={e => { setMinValue(e.target.value); setPage(1); }}
          style={{ ...styles.input, width: 130 }}
        />
        <select value={sort} onChange={e => setSort(e.target.value)} style={styles.select}>
          <option value="score">Sort: Score</option>
          <option value="value">Sort: Value</option>
          <option value="recency">Sort: Recent</option>
        </select>
      </div>

      <div style={styles.tableWrap}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: colors.gray }}>Loading...</div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>Address</th>
                  <th>Trade</th>
                  <th>Permit Value</th>
                  <th>Est. Referral</th>
                  <th>Contact</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Date</th>
                  {user?.review_window_enabled && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {leads.map(lead => (
                  <tr key={lead.id} onClick={() => setSelectedId(lead.id)} style={{ cursor: 'pointer' }}>
                    <td style={{ fontWeight: 500 }}>{lead.address}</td>
                    <td><span style={styles.tradePill}>{lead.trade}</span></td>
                    <td>${Number(lead.permit_value || 0).toLocaleString()}</td>
                    <td style={{ color: colors.cactus, fontWeight: 600 }}>{calcReferral(lead.permit_value)}</td>
                    <td>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', display: 'inline-block', background: lead.has_contact_info ? colors.cactus : colors.gray }} />
                    </td>
                    <td><ScoreBar score={lead.score} /></td>
                    <td>
                      <StatusBadge status={lead.status} />
                      {user?.review_window_enabled && lead.status === 'queued' && lead.review_expires_at && (
                        <CountdownTag expiresAt={lead.review_expires_at} />
                      )}
                    </td>
                    <td style={{ color: colors.gray, fontSize: 13 }}>{lead.scraped_at ? new Date(lead.scraped_at).toLocaleDateString() : ''}</td>
                    {user?.review_window_enabled && (
                      <td>
                        {(lead.status === 'enriched' || lead.status === 'queued') ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button onClick={e => handleApprove(e, lead.id)} style={styles.approveBtn} title="Approve">&#128077;</button>
                            <button onClick={e => handleReject(e, lead.id)} style={styles.rejectBtn} title="Reject">&#128078;</button>
                          </div>
                        ) : null}
                      </td>
                    )}
                  </tr>
                ))}
                {leads.length === 0 && (
                  <tr><td colSpan={user?.review_window_enabled ? 9 : 8} style={{ textAlign: 'center', color: colors.gray, padding: 24 }}>No leads found</td></tr>
                )}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div style={styles.pagination}>
                <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} style={styles.pageBtn}>Prev</button>
                <span style={{ fontSize: 13, color: colors.enchantedeve }}>Page {page} of {totalPages} ({total} total)</span>
                <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} style={styles.pageBtn}>Next</button>
              </div>
            )}
          </>
        )}
      </div>

      <LeadDrawer leadId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}

function ScoreBar({ score }) {
  const s = score || 0;
  const pct = Math.min(s, 100);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <div style={{ width: 50, height: 6, background: '#f3f4f6', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: pct > 60 ? colors.cactus : pct > 30 ? colors.amber : colors.gray, borderRadius: 3 }} />
      </div>
      <span style={{ fontSize: 12, color: colors.enchantedeve }}>{s}</span>
    </div>
  );
}

function CountdownTag({ expiresAt }) {
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    function update() {
      const diff = new Date(expiresAt).getTime() - Date.now();
      if (diff <= 0) { setRemaining('Expired'); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      setRemaining(`${h}h ${m}m`);
    }
    update();
    const id = setInterval(update, 60000);
    return () => clearInterval(id);
  }, [expiresAt]);

  return <span style={{ marginLeft: 6, fontSize: 11, color: colors.amber, fontWeight: 600 }}>{remaining}</span>;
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
  title: { fontSize: 22, fontWeight: 600, color: colors.bark, marginBottom: 20 },
  filters: { display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' },
  input: { padding: '8px 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 13, outline: 'none' },
  select: { padding: '8px 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 13, background: colors.white, outline: 'none', textTransform: 'capitalize' },
  tableWrap: { background: colors.white, borderRadius: 10, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
  tradePill: { background: colors.bloom, color: colors.white, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, textTransform: 'capitalize' },
  approveBtn: { background: '#DEF0D5', border: 'none', borderRadius: 6, padding: '4px 8px', fontSize: 16 },
  rejectBtn: { background: '#FEE2E2', border: 'none', borderRadius: 6, padding: '4px 8px', fontSize: 16 },
  pagination: { display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, padding: '12px 0' },
  pageBtn: { background: colors.trimwhite, border: '1px solid #d1d5db', borderRadius: 6, padding: '6px 14px', fontSize: 13, fontWeight: 500, color: colors.bark },
};
