import { useState, useEffect } from 'react';
import { apiGet, apiPost } from '../../api';
import { colors } from '../../theme';
import MetricCard from '../../components/MetricCard';

export default function AdminSystem() {
  const [system, setSystem] = useState(null);
  const [instantly, setInstantly] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningAll, setRunningAll] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    Promise.all([
      apiGet('/admin/system'),
      apiGet('/admin/system/instantly/status'),
    ]).then(([sys, inst]) => {
      setSystem(sys);
      setInstantly(inst);
    }).finally(() => setLoading(false));
  }, []);

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  async function handleRunAll() {
    setRunningAll(true);
    try {
      await apiPost('/admin/run-scraper-all');
      showToast('Scraper started for all clients');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setRunningAll(false);
    }
  }

  async function handleRunClient(clientId) {
    try {
      await apiPost(`/admin/run-scraper/${clientId}`);
      showToast('Scraper started');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  if (loading) return <div style={{ padding: 40, color: colors.enchantedeve }}>Loading...</div>;

  const lastRun = system?.recent_runs?.[0];
  const lastRunStatus = lastRun
    ? (lastRun.errors && lastRun.errors !== '[]' ? 'failed' : 'success')
    : 'unknown';

  return (
    <div>
      {toast && (
        <div style={{
          ...styles.toast,
          background: toast.type === 'error' ? colors.mutedred : colors.cactus,
        }}>{toast.msg}</div>
      )}

      <h1 style={styles.title}>System Health</h1>

      {/* Status Cards */}
      <div style={styles.cardRow}>
        <div style={styles.statusCard}>
          <div style={styles.statusLabel}>Scraper</div>
          <div style={{ ...styles.statusDot, background: lastRunStatus === 'success' ? colors.cactus : lastRunStatus === 'failed' ? colors.mutedred : colors.gray }} />
          <div style={styles.statusDetail}>
            Last run: {lastRun ? new Date(lastRun.completed_at || lastRun.started_at).toLocaleString() : 'Never'}
          </div>
          {lastRun && (
            <div style={styles.statusDetail}>
              Found: {lastRun.permits_found} | Saved: {lastRun.permits_saved}
            </div>
          )}
        </div>

        <div style={styles.statusCard}>
          <div style={styles.statusLabel}>Enrichment</div>
          <div style={{ ...styles.statusDot, background: system?.pending_enrichment === 0 ? colors.cactus : colors.amber }} />
          <div style={styles.statusDetail}>Pending: {system?.pending_enrichment ?? 0}</div>
          <div style={styles.statusDetail}>
            Last enrichment: {system?.last_enrichment ? new Date(system.last_enrichment).toLocaleString() : 'Never'}
          </div>
        </div>

        <div style={styles.statusCard}>
          <div style={styles.statusLabel}>Instantly</div>
          <div style={{ ...styles.statusDot, background: instantly?.connected ? colors.cactus : colors.mutedred }} />
          <div style={styles.statusDetail}>
            {instantly?.connected ? 'Connected' : 'Disconnected'}
          </div>
          {instantly?.error && <div style={{ ...styles.statusDetail, color: colors.mutedred }}>{instantly.error}</div>}
        </div>
      </div>

      <button onClick={handleRunAll} disabled={runningAll} style={{
        ...styles.btn, background: colors.bloom, marginBottom: 24,
        opacity: runningAll ? 0.7 : 1,
      }}>
        {runningAll ? 'Starting...' : 'Run All Scrapers Now'}
      </button>

      {/* Error Log */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Error Log</h2>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Time</th>
              <th style={styles.th}>Client</th>
              <th style={styles.th}>Source</th>
              <th style={styles.th}>Error</th>
            </tr>
          </thead>
          <tbody>
            {(system?.error_log || []).map((row, i) => (
              <tr key={i} style={{ ...styles.tr, background: 'rgba(185,28,28,0.04)' }}>
                <td style={styles.td}>{row.started_at ? new Date(row.started_at).toLocaleString() : '—'}</td>
                <td style={styles.td}>{row.company_name || `Client #${row.client_id}`}</td>
                <td style={styles.td}>{row.source}</td>
                <td style={{ ...styles.td, color: colors.mutedred, fontSize: 12 }}>{row.errors}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(!system?.error_log || system.error_log.length === 0) && (
          <div style={{ padding: 16, textAlign: 'center', color: colors.gray }}>No errors recorded.</div>
        )}
      </div>

      {/* Per-Client Pipeline */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Per-Client Pipeline</h2>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Client</th>
              <th style={styles.th}>Permits This Month</th>
              <th style={styles.th}>Enrichment Rate</th>
              <th style={styles.th}>Emails Sent</th>
              <th style={styles.th}>Reply Rate</th>
              <th style={styles.th}>Last Run</th>
              <th style={styles.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(system?.per_client || []).map(c => (
              <tr key={c.client_id} style={styles.tr}>
                <td style={{ ...styles.td, fontWeight: 600 }}>{c.company_name}</td>
                <td style={styles.td}>{c.permits_this_month}</td>
                <td style={styles.td}>{c.enrichment_rate}%</td>
                <td style={styles.td}>{c.emails_sent}</td>
                <td style={styles.td}>{c.reply_rate}%</td>
                <td style={styles.td}>{c.last_run ? new Date(c.last_run).toLocaleDateString() : 'Never'}</td>
                <td style={styles.td}>
                  <button onClick={() => handleRunClient(c.client_id)} style={styles.runBtn}>Run Now</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(!system?.per_client || system.per_client.length === 0) && (
          <div style={{ padding: 16, textAlign: 'center', color: colors.gray }}>No active clients.</div>
        )}
      </div>
    </div>
  );
}

const styles = {
  title: { fontSize: 24, fontWeight: 700, color: colors.bark, marginBottom: 20 },
  sectionTitle: { fontSize: 16, fontWeight: 600, color: colors.bark, marginBottom: 12, marginTop: 0 },
  cardRow: { display: 'flex', gap: 16, marginBottom: 20 },
  statusCard: {
    flex: 1, background: colors.white, borderRadius: 10, padding: '16px 20px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  statusLabel: { fontSize: 12, fontWeight: 600, textTransform: 'uppercase', color: colors.enchantedeve, marginBottom: 8 },
  statusDot: { width: 10, height: 10, borderRadius: '50%', marginBottom: 8 },
  statusDetail: { fontSize: 13, color: colors.bark, marginBottom: 2 },
  card: {
    background: colors.white, borderRadius: 10, padding: '20px 24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)', marginBottom: 16, overflow: 'auto',
  },
  btn: { padding: '10px 24px', borderRadius: 6, fontWeight: 600, fontSize: 14, color: colors.white, border: 'none', cursor: 'pointer' },
  runBtn: {
    padding: '4px 10px', borderRadius: 4, fontSize: 12, fontWeight: 600,
    background: colors.bloom, color: colors.white, border: 'none', cursor: 'pointer',
  },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: { textAlign: 'left', padding: '10px 12px', fontWeight: 600, fontSize: 11, textTransform: 'uppercase', color: colors.enchantedeve, borderBottom: `1px solid ${colors.trimwhite}` },
  tr: { borderBottom: `1px solid ${colors.trimwhite}` },
  td: { padding: '8px 12px', verticalAlign: 'middle' },
  toast: {
    position: 'fixed', top: 20, right: 20, padding: '10px 20px', borderRadius: 6,
    color: colors.white, fontSize: 13, fontWeight: 600, zIndex: 1000,
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  },
};
