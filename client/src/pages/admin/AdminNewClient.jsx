import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiPost } from '../../api';
import { colors } from '../../theme';

export default function AdminNewClient() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    company_name: '',
    email: '',
    password: '',
    monthly_rate: 0,
    trades: [],
    weekly_lead_cap: 50,
    territory_geojson: null,
    client_campaign_ids: {},
    admin_notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const drawnItems = useRef(null);

  // Generate random password
  function generatePassword() {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    let pwd = '';
    for (let i = 0; i < 12; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    setForm(f => ({ ...f, password: pwd }));
  }

  // Initialize map
  useEffect(() => {
    if (mapInstance.current || !mapRef.current) return;
    const L = window.L;
    if (!L) return;

    const map = L.map(mapRef.current).setView([30.2672, -97.7431], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const drawn = new L.FeatureGroup();
    map.addLayer(drawn);
    drawnItems.current = drawn;

    const drawControl = new L.Control.Draw({
      edit: { featureGroup: drawn },
      draw: {
        polygon: { shapeOptions: { color: colors.bloom, weight: 2 } },
        rectangle: false, circle: false, circlemarker: false, marker: false, polyline: false,
      },
    });
    map.addControl(drawControl);

    map.on(L.Draw.Event.CREATED, e => {
      drawn.clearLayers();
      drawn.addLayer(e.layer);
      const geojson = drawn.toGeoJSON();
      setForm(f => ({ ...f, territory_geojson: geojson }));
    });
    map.on(L.Draw.Event.DELETED, () => {
      setForm(f => ({ ...f, territory_geojson: null }));
    });

    mapInstance.current = map;
    return () => { map.remove(); mapInstance.current = null; };
  }, []);

  function toggleTrade(trade) {
    setForm(f => {
      const trades = f.trades.includes(trade)
        ? f.trades.filter(t => t !== trade)
        : [...f.trades, trade];
      return { ...f, trades };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!form.company_name || !form.email || !form.password) {
      return setError('Company name, email, and password are required.');
    }
    if (form.trades.length === 0) {
      return setError('Select at least one trade.');
    }

    setSubmitting(true);
    try {
      const result = await apiPost('/admin/clients', {
        company_name: form.company_name,
        email: form.email,
        password: form.password,
        monthly_rate: form.monthly_rate,
        trades: form.trades,
        weekly_lead_cap: form.weekly_lead_cap,
        territory_geojson: form.territory_geojson,
        client_campaign_ids: form.client_campaign_ids,
        admin_notes: form.admin_notes,
      });
      setSuccess({
        id: result.id,
        email: form.email,
        password: form.password,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div>
        <h1 style={styles.title}>Client Created</h1>
        <div style={styles.successCard}>
          <div style={{ fontSize: 16, fontWeight: 600, color: colors.cactus, marginBottom: 16 }}>Account created successfully!</div>
          <div style={styles.credentialRow}>
            <span style={styles.credLabel}>Login URL:</span>
            <code style={styles.credValue}>{window.location.origin}/login</code>
          </div>
          <div style={styles.credentialRow}>
            <span style={styles.credLabel}>Email:</span>
            <code style={styles.credValue}>{success.email}</code>
          </div>
          <div style={styles.credentialRow}>
            <span style={styles.credLabel}>Password:</span>
            <code style={styles.credValue}>{success.password}</code>
          </div>
          <button onClick={() => {
            navigator.clipboard.writeText(`Login: ${window.location.origin}/login\nEmail: ${success.email}\nPassword: ${success.password}`);
          }} style={{ ...styles.btn, background: colors.bloom, marginTop: 16 }}>
            Copy Credentials
          </button>
          <button onClick={() => navigate(`/admin/clients/${success.id}`)} style={{ ...styles.btn, background: colors.enchantedeve, marginTop: 8, marginLeft: 8 }}>
            View Client
          </button>
        </div>
      </div>
    );
  }

  const tradeOptions = ['electrical', 'plumbing', 'hvac'];

  return (
    <div>
      <h1 style={styles.title}>New Client Onboarding</h1>

      <form onSubmit={handleSubmit}>
        {error && <div style={styles.error}>{error}</div>}

        {/* Company Info */}
        <div style={styles.card}>
          <h2 style={styles.sectionTitle}>Company Info</h2>
          <div style={styles.grid}>
            <div style={styles.field}>
              <label style={styles.label}>Company Name *</label>
              <input type="text" value={form.company_name} onChange={e => setForm(f => ({ ...f, company_name: e.target.value }))} style={styles.input} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Email *</label>
              <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} style={styles.input} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Temporary Password *</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input type="text" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} style={{ ...styles.input, flex: 1 }} />
                <button type="button" onClick={generatePassword} style={{ ...styles.btn, background: colors.enchantedeve, fontSize: 12, padding: '6px 12px' }}>Generate</button>
              </div>
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Monthly Rate ($)</label>
              <input type="number" value={form.monthly_rate} onChange={e => setForm(f => ({ ...f, monthly_rate: parseInt(e.target.value) || 0 }))} style={styles.input} />
            </div>
          </div>
        </div>

        {/* Trades */}
        <div style={styles.card}>
          <h2 style={styles.sectionTitle}>Trades *</h2>
          <div style={{ display: 'flex', gap: 20 }}>
            {tradeOptions.map(t => (
              <label key={t} style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', textTransform: 'capitalize' }}>
                <input type="checkbox" checked={form.trades.includes(t)} onChange={() => toggleTrade(t)} />
                {t}
              </label>
            ))}
          </div>
        </div>

        {/* Campaign IDs */}
        {form.trades.length > 0 && (
          <div style={styles.card}>
            <h2 style={styles.sectionTitle}>Instantly Campaign IDs</h2>
            {form.trades.map(t => (
              <div key={t} style={styles.field}>
                <label style={styles.label}>INSTANTLY_CAMPAIGN_{t.toUpperCase()}</label>
                <input
                  type="text"
                  placeholder={`Campaign ID for ${t}`}
                  value={form.client_campaign_ids[t] || ''}
                  onChange={e => setForm(f => ({
                    ...f,
                    client_campaign_ids: { ...f.client_campaign_ids, [t]: e.target.value }
                  }))}
                  style={styles.input}
                />
              </div>
            ))}
          </div>
        )}

        {/* Additional Settings */}
        <div style={styles.card}>
          <h2 style={styles.sectionTitle}>Additional Settings</h2>
          <div style={styles.grid}>
            <div style={styles.field}>
              <label style={styles.label}>Weekly Lead Cap</label>
              <input type="number" value={form.weekly_lead_cap} onChange={e => setForm(f => ({ ...f, weekly_lead_cap: parseInt(e.target.value) || 50 }))} style={styles.input} />
            </div>
          </div>
          <div style={{ ...styles.field, marginTop: 12 }}>
            <label style={styles.label}>Admin Notes</label>
            <textarea value={form.admin_notes} onChange={e => setForm(f => ({ ...f, admin_notes: e.target.value }))} placeholder="Internal notes..." style={styles.textarea} />
          </div>
        </div>

        {/* Territory Map */}
        <div style={styles.card}>
          <h2 style={styles.sectionTitle}>Territory (Optional)</h2>
          <p style={{ fontSize: 13, color: colors.enchantedeve, marginBottom: 8 }}>Draw a polygon to define the service territory, or leave blank for all of Austin.</p>
          <div ref={mapRef} style={{ height: 350, borderRadius: 8, border: `1px solid ${colors.trimwhite}` }} />
        </div>

        <button type="submit" disabled={submitting} style={{ ...styles.btn, background: colors.bloom, fontSize: 15, padding: '12px 32px', opacity: submitting ? 0.7 : 1 }}>
          {submitting ? 'Creating...' : 'Create Client'}
        </button>
      </form>
    </div>
  );
}

const styles = {
  title: { fontSize: 24, fontWeight: 700, color: colors.bark, marginBottom: 20 },
  sectionTitle: { fontSize: 16, fontWeight: 600, color: colors.bark, marginBottom: 12, marginTop: 0 },
  card: {
    background: colors.white, borderRadius: 10, padding: '20px 24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)', marginBottom: 16,
  },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 },
  field: { marginBottom: 8 },
  label: { display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: colors.enchantedeve, marginBottom: 4 },
  input: { padding: '8px 10px', borderRadius: 6, border: '1px solid #ddd', fontSize: 13, width: '100%', boxSizing: 'border-box' },
  textarea: { width: '100%', minHeight: 60, padding: '8px 10px', borderRadius: 6, border: '1px solid #ddd', fontSize: 13, resize: 'vertical', boxSizing: 'border-box' },
  btn: { padding: '8px 20px', borderRadius: 6, fontWeight: 600, fontSize: 13, color: colors.white, border: 'none', cursor: 'pointer' },
  error: { background: '#FEE2E2', color: colors.mutedred, padding: '10px 16px', borderRadius: 6, fontSize: 13, marginBottom: 12 },
  successCard: {
    background: colors.white, borderRadius: 10, padding: '24px 28px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)', maxWidth: 500,
  },
  credentialRow: { display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' },
  credLabel: { fontSize: 13, fontWeight: 600, color: colors.enchantedeve, width: 100 },
  credValue: { fontSize: 13, background: colors.trimwhite, padding: '4px 8px', borderRadius: 4, fontFamily: 'monospace' },
};
