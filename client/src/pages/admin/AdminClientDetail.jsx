import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiGet, apiPatch, apiPost } from '../../api';
import { colors } from '../../theme';
import StatusBadge from '../../components/StatusBadge';

export default function AdminClientDetail() {
  const { id } = useParams();
  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({ amount_cents: 0, due_date: '', notes: '' });

  // Editable fields
  const [editFields, setEditFields] = useState({});

  useEffect(() => { loadClient(); }, [id]);

  async function loadClient() {
    setLoading(true);
    const data = await apiGet(`/admin/clients/${id}`);
    setClient(data);
    setEditFields({
      monthly_rate: data.monthly_rate,
      weekly_lead_cap: data.weekly_lead_cap,
      trades: data.trades,
      outreach_paused: data.outreach_paused,
      review_window_enabled: data.review_window_enabled,
      outreach_send_hour: data.outreach_send_hour,
      scoring_weights: data.scoring_weights,
      admin_notes: data.admin_notes || '',
      client_campaign_ids: data.client_campaign_ids || {},
    });
    setInvoiceForm(f => ({ ...f, amount_cents: data.monthly_rate * 100 }));
    setLoading(false);
  }

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  async function saveField(field, value) {
    try {
      await apiPatch(`/admin/clients/${id}`, { [field]: value });
      showToast(`${field} updated`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleSaveSettings() {
    try {
      const updated = await apiPatch(`/admin/clients/${id}`, editFields);
      setClient(prev => ({ ...prev, ...updated }));
      showToast('Settings saved');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function handleStatusChange(newStatus) {
    await apiPatch(`/admin/clients/${id}`, { status: newStatus });
    setClient(prev => ({ ...prev, status: newStatus }));
    showToast(`Status changed to ${newStatus}`);
  }

  async function handleMarkPaid(invoiceId) {
    await apiPatch(`/admin/invoices/${invoiceId}`, { status: 'paid', paid_date: new Date().toISOString().split('T')[0] });
    loadClient();
    showToast('Invoice marked as paid');
  }

  async function handleCreateInvoice() {
    const dueDate = invoiceForm.due_date || getNextMonthFirst();
    await apiPost('/admin/invoices', {
      client_id: parseInt(id),
      amount_cents: parseInt(invoiceForm.amount_cents),
      due_date: dueDate,
      notes: invoiceForm.notes,
    });
    setInvoiceModal(false);
    loadClient();
    showToast('Invoice created');
  }

  async function handleTrigger(endpoint) {
    showToast('Started...', 'info');
    try {
      await apiPost(endpoint);
      showToast('Job started successfully');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function getNextMonthFirst() {
    const d = new Date();
    d.setMonth(d.getMonth() + 1, 1);
    return d.toISOString().split('T')[0];
  }

  if (loading) return <div style={{ padding: 40, color: colors.enchantedeve }}>Loading...</div>;
  if (!client) return <div style={{ padding: 40 }}>Client not found</div>;

  const tradeOptions = ['electrical', 'plumbing', 'hvac'];

  return (
    <div>
      {toast && (
        <div style={{
          ...styles.toast,
          background: toast.type === 'error' ? colors.mutedred : toast.type === 'info' ? colors.enchantedeve : colors.cactus,
        }}>{toast.msg}</div>
      )}

      <Link to="/admin" style={{ color: colors.sand, fontSize: 13, textDecoration: 'none', fontWeight: 600 }}>Back to Clients</Link>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12, marginBottom: 24 }}>
        <h1 style={styles.title}>{client.company_name}</h1>
        <StatusBadge status={client.status} />
        <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
          {(client.status === 'active' || client.status === 'trial') && (
            <button onClick={() => handleStatusChange('suspended')} style={{ ...styles.btn, background: colors.mutedred }}>Suspend</button>
          )}
          {client.status === 'suspended' && (
            <button onClick={() => handleStatusChange('active')} style={{ ...styles.btn, background: colors.cactus }}>Reactivate</button>
          )}
        </div>
      </div>

      {/* Settings Card */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Account Settings</h2>
        <div style={styles.grid}>
          <div style={styles.field}>
            <label style={styles.label}>Email</label>
            <div style={styles.value}>{client.email}</div>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Monthly Rate ($)</label>
            <input type="number" value={editFields.monthly_rate} onChange={e => setEditFields(f => ({ ...f, monthly_rate: parseInt(e.target.value) || 0 }))} style={styles.input} />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Weekly Lead Cap</label>
            <input type="number" value={editFields.weekly_lead_cap} onChange={e => setEditFields(f => ({ ...f, weekly_lead_cap: parseInt(e.target.value) || 0 }))} style={styles.input} />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Send Hour</label>
            <input type="number" min={6} max={20} value={editFields.outreach_send_hour} onChange={e => setEditFields(f => ({ ...f, outreach_send_hour: parseInt(e.target.value) }))} style={styles.input} />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Trades</label>
            <div style={{ display: 'flex', gap: 12 }}>
              {tradeOptions.map(t => (
                <label key={t} style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                  <input type="checkbox" checked={editFields.trades?.includes(t)} onChange={e => {
                    const trades = e.target.checked
                      ? [...(editFields.trades || []), t]
                      : (editFields.trades || []).filter(x => x !== t);
                    setEditFields(f => ({ ...f, trades }));
                  }} />
                  {t}
                </label>
              ))}
            </div>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Outreach Paused</label>
            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={editFields.outreach_paused} onChange={e => setEditFields(f => ({ ...f, outreach_paused: e.target.checked }))} />
              Paused
            </label>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Review Window</label>
            <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={editFields.review_window_enabled} onChange={e => setEditFields(f => ({ ...f, review_window_enabled: e.target.checked }))} />
              Enabled
            </label>
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Suppression List</label>
            <div style={styles.value}>{client.suppression_list?.length || 0} entries</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
          <div style={{ flex: 1 }}>
            <label style={styles.label}>Scoring Weights</label>
            <div style={{ display: 'flex', gap: 12 }}>
              {['value', 'recency', 'proximity'].map(w => (
                <label key={w} style={{ fontSize: 12 }}>
                  {w}
                  <input type="number" min={0} max={10} value={editFields.scoring_weights?.[w] ?? 0}
                    onChange={e => setEditFields(f => ({ ...f, scoring_weights: { ...f.scoring_weights, [w]: parseInt(e.target.value) || 0 } }))}
                    style={{ ...styles.input, width: 50, marginLeft: 4 }} />
                </label>
              ))}
            </div>
          </div>
        </div>
        <button onClick={handleSaveSettings} style={{ ...styles.btn, background: colors.bloom, marginTop: 16 }}>Save Changes</button>
      </div>

      {/* Campaign IDs Card */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Instantly Campaign IDs</h2>
        {tradeOptions.map(t => (
          <div key={t} style={{ marginBottom: 8 }}>
            <label style={styles.label}>{t.toUpperCase()}</label>
            <input
              type="text"
              placeholder={`INSTANTLY_CAMPAIGN_${t.toUpperCase()}`}
              value={editFields.client_campaign_ids?.[t] || ''}
              onChange={e => setEditFields(f => ({
                ...f,
                client_campaign_ids: { ...f.client_campaign_ids, [t]: e.target.value }
              }))}
              style={styles.input}
            />
          </div>
        ))}
        <button onClick={() => saveField('client_campaign_ids', editFields.client_campaign_ids)} style={{ ...styles.btn, background: colors.bloom, marginTop: 8 }}>Save Campaign IDs</button>
      </div>

      {/* Admin Notes Card */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Admin Notes</h2>
        <textarea
          value={editFields.admin_notes}
          onChange={e => setEditFields(f => ({ ...f, admin_notes: e.target.value }))}
          placeholder="Internal notes about this client..."
          style={styles.textarea}
        />
        <button onClick={() => saveField('admin_notes', editFields.admin_notes)} style={{ ...styles.btn, background: colors.bloom, marginTop: 8 }}>Save Notes</button>
      </div>

      {/* Invoice History */}
      <div style={styles.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 style={styles.sectionTitle}>Invoice History</h2>
          <button onClick={() => { setInvoiceForm({ amount_cents: client.monthly_rate * 100, due_date: getNextMonthFirst(), notes: '' }); setInvoiceModal(true); }} style={{ ...styles.btn, background: colors.bloom }}>Create Invoice</button>
        </div>
        {invoiceModal && (
          <div style={styles.modalOverlay}>
            <div style={styles.modal}>
              <h3 style={{ marginBottom: 12, color: colors.bark }}>New Invoice</h3>
              <div style={styles.field}>
                <label style={styles.label}>Amount (cents)</label>
                <input type="number" value={invoiceForm.amount_cents} onChange={e => setInvoiceForm(f => ({ ...f, amount_cents: e.target.value }))} style={styles.input} />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Due Date</label>
                <input type="date" value={invoiceForm.due_date} onChange={e => setInvoiceForm(f => ({ ...f, due_date: e.target.value }))} style={styles.input} />
              </div>
              <div style={styles.field}>
                <label style={styles.label}>Notes</label>
                <textarea value={invoiceForm.notes} onChange={e => setInvoiceForm(f => ({ ...f, notes: e.target.value }))} style={{ ...styles.textarea, minHeight: 60 }} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button onClick={handleCreateInvoice} style={{ ...styles.btn, background: colors.bloom }}>Create</button>
                <button onClick={() => setInvoiceModal(false)} style={{ ...styles.btn, background: colors.gray }}>Cancel</button>
              </div>
            </div>
          </div>
        )}
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Amount</th>
              <th style={styles.th}>Due Date</th>
              <th style={styles.th}>Paid Date</th>
              <th style={styles.th}>Status</th>
              <th style={styles.th}>Notes</th>
              <th style={styles.th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {(client.invoices || []).map(inv => (
              <tr key={inv.id} style={styles.tr}>
                <td style={styles.td}>${(inv.amount_cents / 100).toFixed(2)}</td>
                <td style={styles.td}>{inv.due_date}</td>
                <td style={styles.td}>{inv.paid_date || '—'}</td>
                <td style={styles.td}><StatusBadge status={inv.status} /></td>
                <td style={styles.td}>{inv.notes || '—'}</td>
                <td style={styles.td}>
                  {(inv.status === 'pending' || inv.status === 'overdue') && (
                    <button onClick={() => handleMarkPaid(inv.id)} style={{ ...styles.smallBtn, background: colors.cactus }}>Mark Paid</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(!client.invoices || client.invoices.length === 0) && (
          <div style={{ padding: 16, textAlign: 'center', color: colors.gray }}>No invoices yet.</div>
        )}
      </div>

      {/* Recent Permits */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Recent Permits</h2>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Address</th>
              <th style={styles.th}>Trade</th>
              <th style={styles.th}>Permit #</th>
              <th style={styles.th}>Value</th>
              <th style={styles.th}>Contractor</th>
              <th style={styles.th}>Contact</th>
              <th style={styles.th}>Status</th>
              <th style={styles.th}>Score</th>
              <th style={styles.th}>Scraped</th>
            </tr>
          </thead>
          <tbody>
            {(client.recent_permits || []).slice(0, 20).map(p => (
              <tr key={p.id} style={styles.tr}>
                <td style={styles.td}>{p.address}</td>
                <td style={styles.td}><span style={{ textTransform: 'capitalize' }}>{p.trade}</span></td>
                <td style={styles.td}>{p.permit_number}</td>
                <td style={styles.td}>{p.permit_value ? `$${p.permit_value.toLocaleString()}` : '—'}</td>
                <td style={styles.td}>{p.contractor_name || '—'}</td>
                <td style={{ ...styles.td, color: p.has_contact_info ? colors.cactus : colors.gray }}>{p.has_contact_info ? 'Yes' : 'No'}</td>
                <td style={styles.td}><StatusBadge status={p.status} /></td>
                <td style={styles.td}>{p.score != null ? p.score.toFixed(1) : '—'}</td>
                <td style={styles.td}>{p.scraped_at ? new Date(p.scraped_at).toLocaleDateString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(!client.recent_permits || client.recent_permits.length === 0) && (
          <div style={{ padding: 16, textAlign: 'center', color: colors.gray }}>No permits yet.</div>
        )}
      </div>

      {/* Manual Triggers */}
      <div style={styles.card}>
        <h2 style={styles.sectionTitle}>Manual Triggers</h2>
        <div style={{ display: 'flex', gap: 12 }}>
          <button onClick={() => handleTrigger(`/admin/run-scraper/${id}`)} style={{ ...styles.btn, background: colors.bloom }}>Run Scraper</button>
          <button onClick={() => handleTrigger(`/admin/run-enrichment/${id}`)} style={{ ...styles.btn, background: colors.enchantedeve }}>Run Enrichment</button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  title: { fontSize: 24, fontWeight: 700, color: colors.bark, margin: 0 },
  sectionTitle: { fontSize: 16, fontWeight: 600, color: colors.bark, marginBottom: 12, marginTop: 0 },
  card: {
    background: colors.white, borderRadius: 10, padding: '20px 24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)', marginBottom: 16, overflow: 'auto',
  },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 },
  field: { marginBottom: 8 },
  label: { display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: colors.enchantedeve, marginBottom: 4 },
  value: { fontSize: 14, color: colors.bark },
  input: { padding: '6px 10px', borderRadius: 4, border: '1px solid #ddd', fontSize: 13, width: '100%', boxSizing: 'border-box' },
  textarea: { width: '100%', minHeight: 80, padding: '8px 10px', borderRadius: 6, border: '1px solid #ddd', fontSize: 13, resize: 'vertical', boxSizing: 'border-box' },
  btn: { padding: '8px 20px', borderRadius: 6, fontWeight: 600, fontSize: 13, color: colors.white, border: 'none', cursor: 'pointer' },
  smallBtn: { padding: '4px 10px', borderRadius: 4, fontSize: 12, fontWeight: 600, color: colors.white, border: 'none', cursor: 'pointer' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: { textAlign: 'left', padding: '10px 12px', fontWeight: 600, fontSize: 11, textTransform: 'uppercase', color: colors.enchantedeve, borderBottom: `1px solid ${colors.trimwhite}` },
  tr: { borderBottom: `1px solid ${colors.trimwhite}` },
  td: { padding: '8px 12px', verticalAlign: 'middle' },
  toast: {
    position: 'fixed', top: 20, right: 20, padding: '10px 20px', borderRadius: 6,
    color: colors.white, fontSize: 13, fontWeight: 600, zIndex: 1000,
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  },
  modalOverlay: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 500,
  },
  modal: {
    background: colors.white, borderRadius: 10, padding: '24px 28px', width: 400,
    boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
  },
};
