import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiPatch, apiPost } from '../api';
import { colors } from '../theme';

const tabs = ['Territory', 'Outreach Controls', 'Email Template', 'Suppression & Account'];

export default function Settings() {
  const [activeTab, setActiveTab] = useState(0);
  const { user, refreshUser } = useAuth();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet('/client/me').then(data => { setSettings(data); setLoading(false); });
  }, []);

  async function saveSettings(patch) {
    const updated = await apiPatch('/client/me/settings', patch);
    setSettings(updated);
    await refreshUser();
  }

  if (loading) return <div style={{ color: colors.gray, padding: 40 }}>Loading settings...</div>;

  return (
    <div>
      <h1 style={{ fontSize: 22, fontWeight: 600, color: colors.bark, marginBottom: 20 }}>Settings</h1>
      <div style={styles.tabRow}>
        {tabs.map((t, i) => (
          <button key={t} onClick={() => setActiveTab(i)} style={{
            ...styles.tab,
            color: activeTab === i ? colors.bloom : colors.enchantedeve,
            borderBottom: activeTab === i ? `2px solid ${colors.bloom}` : '2px solid transparent',
          }}>{t}</button>
        ))}
      </div>
      <div style={styles.content}>
        {activeTab === 0 && <TerritoryTab settings={settings} saveSettings={saveSettings} />}
        {activeTab === 1 && <OutreachTab settings={settings} saveSettings={saveSettings} />}
        {activeTab === 2 && <EmailTemplateTab settings={settings} saveSettings={saveSettings} />}
        {activeTab === 3 && <SuppressionAccountTab settings={settings} saveSettings={saveSettings} />}
      </div>
    </div>
  );
}

/* ─── TERRITORY TAB ─── */
function TerritoryTab({ settings, saveSettings }) {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const drawnItems = useRef(null);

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

    if (settings?.territory_geojson) {
      const geo = L.geoJSON(settings.territory_geojson);
      geo.eachLayer(layer => drawn.addLayer(layer));
      map.fitBounds(drawn.getBounds(), { padding: [30, 30] });
    }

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
      saveSettings({ territory_geojson: geojson });
    });

    map.on(L.Draw.Event.DELETED, () => {
      saveSettings({ territory_geojson: null });
    });

    mapInstance.current = map;

    return () => { map.remove(); mapInstance.current = null; };
  }, []);

  function clearTerritory() {
    if (drawnItems.current) drawnItems.current.clearLayers();
    saveSettings({ territory_geojson: null });
  }

  return (
    <div>
      <p style={styles.desc}>Draw a polygon on the map to define your service territory. Only permits within this area will be delivered.</p>
      <div ref={mapRef} style={{ height: 400, borderRadius: 10, overflow: 'hidden', marginBottom: 12 }} />
      <button onClick={clearTerritory} style={styles.secondaryBtn}>Clear territory (receive all Austin permits)</button>
    </div>
  );
}

/* ─── OUTREACH CONTROLS TAB ─── */
function OutreachTab({ settings, saveSettings }) {
  const [paused, setPaused] = useState(settings?.outreach_paused || false);
  const [cap, setCap] = useState(settings?.weekly_lead_cap || 50);
  const [reviewEnabled, setReviewEnabled] = useState(settings?.review_window_enabled || false);
  const [days, setDays] = useState(settings?.outreach_send_days || [1, 2, 3, 4, 5]);
  const [hour, setHour] = useState(settings?.outreach_send_hour ?? 9);
  const [weights, setWeights] = useState(settings?.scoring_weights || { value: 5, recency: 3, proximity: 2 });

  function togglePaused() {
    const next = !paused;
    setPaused(next);
    saveSettings({ outreach_paused: next });
  }

  function handleCapChange(e) {
    const val = parseInt(e.target.value);
    setCap(val);
  }

  function handleCapRelease() {
    saveSettings({ weekly_lead_cap: cap });
  }

  function toggleReview() {
    const next = !reviewEnabled;
    setReviewEnabled(next);
    saveSettings({ review_window_enabled: next ? 1 : 0 });
  }

  function toggleDay(day) {
    const next = days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort();
    setDays(next);
    saveSettings({ outreach_send_days: next });
  }

  function handleHour(e) {
    const val = parseInt(e.target.value);
    setHour(val);
    saveSettings({ outreach_send_hour: val });
  }

  function handleWeight(key, val) {
    const next = { ...weights, [key]: parseInt(val) };
    setWeights(next);
  }

  function saveWeights() {
    saveSettings({ scoring_weights: weights });
  }

  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Pause toggle */}
      <div style={styles.controlCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={styles.controlLabel}>{paused ? 'Outreach Paused' : 'Outreach Active'}</div>
            <div style={styles.controlNote}>Your subscription continues while paused. Leads are still collected.</div>
          </div>
          <button onClick={togglePaused} style={{
            ...styles.toggle,
            background: paused ? colors.gray : colors.bloom,
          }}>
            <span style={{
              ...styles.toggleDot,
              transform: paused ? 'translateX(0)' : 'translateX(22px)',
            }} />
          </button>
        </div>
      </div>

      {/* Weekly cap */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Weekly Lead Cap: {cap}</div>
        <input type="range" min={5} max={200} step={5} value={cap}
          onChange={handleCapChange} onMouseUp={handleCapRelease} onTouchEnd={handleCapRelease}
          style={{ width: '100%', accentColor: colors.bloom }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: colors.gray }}>
          <span>5</span><span>200</span>
        </div>
      </div>

      {/* Review window */}
      <div style={styles.controlCard}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={styles.controlLabel}>Review leads before sending (8-hour window)</div>
            {reviewEnabled && (
              <div style={styles.controlNote}>You'll have 8 hours to approve or reject each enriched lead before it's sent. Unanswered leads auto-send after 8 hours.</div>
            )}
          </div>
          <button onClick={toggleReview} style={{
            ...styles.toggle,
            background: reviewEnabled ? colors.bloom : colors.gray,
          }}>
            <span style={{
              ...styles.toggleDot,
              transform: reviewEnabled ? 'translateX(22px)' : 'translateX(0)',
            }} />
          </button>
        </div>
      </div>

      {/* Outreach timing */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Outreach Timing</div>
        <div style={styles.controlNote}>Emails go out on selected days at the selected hour.</div>
        <div style={{ display: 'flex', gap: 6, marginTop: 10, marginBottom: 12 }}>
          {dayLabels.map((label, i) => (
            <button key={i} onClick={() => toggleDay(i + 1)} style={{
              padding: '6px 10px', borderRadius: 6, fontSize: 12, fontWeight: 600,
              background: days.includes(i + 1) ? colors.bloom : '#f3f4f6',
              color: days.includes(i + 1) ? colors.white : colors.gray,
              border: 'none',
            }}>{label}</button>
          ))}
        </div>
        <select value={hour} onChange={handleHour} style={styles.select}>
          {Array.from({ length: 15 }, (_, i) => i + 6).map(h => (
            <option key={h} value={h}>{h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`}</option>
          ))}
        </select>
      </div>

      {/* Scoring weights */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Lead Scoring Weights</div>
        <div style={styles.controlNote}>Higher weights mean leads matching that criteria appear at the top of your queue.</div>
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <WeightSlider label="Job Value priority" sublabel="Higher-value permits score higher" value={weights.value} onChange={v => handleWeight('value', v)} />
          <WeightSlider label="Recency priority" sublabel="More recently filed permits score higher" value={weights.recency} onChange={v => handleWeight('recency', v)} />
          <WeightSlider label="Proximity priority" sublabel="Closer to your territory center scores higher" value={weights.proximity} onChange={v => handleWeight('proximity', v)} />
        </div>
        <button onClick={saveWeights} style={{ ...styles.primaryBtn, marginTop: 12 }}>Save weights</button>
      </div>
    </div>
  );
}

function WeightSlider({ label, sublabel, value, onChange }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
        <span style={{ fontSize: 13, color: colors.bloom, fontWeight: 600 }}>{value}</span>
      </div>
      <div style={{ fontSize: 11, color: colors.gray, marginBottom: 4 }}>{sublabel}</div>
      <input type="range" min={1} max={10} value={value} onChange={e => onChange(e.target.value)}
        style={{ width: '100%', accentColor: colors.bloom }} />
    </div>
  );
}

/* ─── EMAIL TEMPLATE TAB ─── */
function EmailTemplateTab() {
  const [option, setOption] = useState('A');
  const [customIntro, setCustomIntro] = useState('Hi there,');
  const [customName, setCustomName] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customSignoff, setCustomSignoff] = useState('Best regards');
  const [freeText, setFreeText] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const suggestedEmail = `Hi {{contractor_name}},

I noticed a new {{trade}} permit was just filed at {{address}}. We help contractors like you win more jobs in the Austin area.

Our clients typically see a strong pipeline of qualified leads within the first month. I'd love to connect and show you how {{company_name}} can help.

Would you be open to a quick call this week?

Best,
Ocotillio Team`;

  const requiredVars = ['{{address}}', '{{trade}}', '{{company_name}}'];
  const freeTextWords = freeText.trim().split(/\s+/).filter(Boolean).length;
  const missingVars = requiredVars.filter(v => !freeText.includes(v));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Option A */}
      <div onClick={() => setOption('A')} style={{ ...styles.radioCard, borderColor: option === 'A' ? colors.bloom : '#e5e7eb' }}>
        <div style={styles.radioHeader}>
          <span style={{ ...styles.radioDot, background: option === 'A' ? colors.bloom : '#d1d5db' }} />
          <span style={{ fontWeight: 600, fontSize: 14 }}>Suggested email (read-only)</span>
        </div>
        {option === 'A' && (
          <pre style={styles.emailPreview}>{suggestedEmail}</pre>
        )}
      </div>

      {/* Option B */}
      <div onClick={() => setOption('B')} style={{ ...styles.radioCard, borderColor: option === 'B' ? colors.bloom : '#e5e7eb' }}>
        <div style={styles.radioHeader}>
          <span style={{ ...styles.radioDot, background: option === 'B' ? colors.bloom : '#d1d5db' }} />
          <span style={{ fontWeight: 600, fontSize: 14 }}>Use our template (customize intro & sign-off)</span>
        </div>
        {option === 'B' && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input placeholder="Intro line" value={customIntro} onChange={e => setCustomIntro(e.target.value)} style={styles.input} />
            <div style={{ padding: '10px 12px', background: '#FEF3C7', borderRadius: 6, fontSize: 13, color: '#92400E' }}>
              <strong>Locked:</strong> Permit address, permit type, referral pitch line
            </div>
            <input placeholder="Your name" value={customName} onChange={e => setCustomName(e.target.value)} style={styles.input} />
            <input placeholder="Your title" value={customTitle} onChange={e => setCustomTitle(e.target.value)} style={styles.input} />
            <input placeholder="Sign-off" value={customSignoff} onChange={e => setCustomSignoff(e.target.value)} style={styles.input} />
            <div style={{ fontSize: 12, color: colors.gray }}>
              Word count: {(customIntro + customName + customTitle + customSignoff).split(/\s+/).filter(Boolean).length}/120
            </div>
          </div>
        )}
      </div>

      {/* Option C */}
      <div onClick={() => setOption('C')} style={{ ...styles.radioCard, borderColor: option === 'C' ? colors.bloom : '#e5e7eb' }}>
        <div style={styles.radioHeader}>
          <span style={{ ...styles.radioDot, background: option === 'C' ? colors.bloom : '#d1d5db' }} />
          <span style={{ fontWeight: 600, fontSize: 14 }}>Write my own</span>
        </div>
        {option === 'C' && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
              {requiredVars.map(v => (
                <span key={v} style={{ background: colors.bloom, color: colors.white, padding: '2px 8px', borderRadius: 4, fontSize: 12 }}>{v}</span>
              ))}
              <span style={{ fontSize: 12, color: colors.gray }}>Required variables</span>
            </div>
            <textarea
              value={freeText}
              onChange={e => setFreeText(e.target.value)}
              rows={8}
              style={{ ...styles.input, width: '100%', resize: 'vertical' }}
              placeholder="Write your email here. Include the required variables above."
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
              <span style={{ fontSize: 12, color: freeTextWords > 120 ? colors.mutedred : colors.gray }}>
                {freeTextWords}/120 words {freeTextWords > 120 && '(over limit)'}
              </span>
              {missingVars.length > 0 && (
                <span style={{ fontSize: 12, color: colors.amber }}>Missing: {missingVars.join(', ')}</span>
              )}
            </div>
          </div>
        )}
      </div>

      <button onClick={() => setShowPreview(!showPreview)} style={styles.secondaryBtn}>
        {showPreview ? 'Hide Preview' : 'Preview Email'}
      </button>

      {showPreview && (
        <div style={styles.previewBox}>
          <div style={{ fontSize: 12, color: colors.enchantedeve, marginBottom: 8 }}>Preview with sample data:</div>
          <div style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {(option === 'C' ? freeText : suggestedEmail)
              .replace(/\{\{address\}\}/g, '1234 Oak Hill Dr, Austin TX')
              .replace(/\{\{trade\}\}/g, 'electrical')
              .replace(/\{\{company_name\}\}/g, 'Acme Electric')
              .replace(/\{\{contractor_name\}\}/g, 'John Smith')}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── SUPPRESSION & ACCOUNT TAB ─── */
function SuppressionAccountTab({ settings, saveSettings }) {
  const [pasteText, setPasteText] = useState('');
  const [suppList, setSuppList] = useState(settings?.suppression_list || []);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [wireInfo, setWireInfo] = useState(null);
  const [invoices, setInvoices] = useState([]);

  useEffect(() => {
    apiGet('/client/billing/wire-instructions').then(setWireInfo).catch(() => {});
    apiGet('/client/me/invoices').then(setInvoices).catch(() => {});
  }, []);

  function addSuppression() {
    const names = pasteText.split('\n').map(s => s.trim()).filter(Boolean);
    if (names.length === 0) return;
    const next = [...new Set([...suppList, ...names])];
    setSuppList(next);
    saveSettings({ suppression_list: next });
    setPasteText('');
  }

  function removeSuppression(name) {
    const next = suppList.filter(n => n !== name);
    setSuppList(next);
    saveSettings({ suppression_list: next });
  }

  function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target.result;
      const names = text.split('\n').map(s => s.replace(/"/g, '').trim()).filter(Boolean);
      if (names.length > 0) {
        const next = [...new Set([...suppList, ...names])];
        setSuppList(next);
        saveSettings({ suppression_list: next });
      }
    };
    reader.readAsText(file);
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwMsg('');
    try {
      await apiPost('/client/me/change-password', { current_password: currentPw, new_password: newPw });
      setPwMsg('Password changed successfully');
      setCurrentPw('');
      setNewPw('');
    } catch (err) {
      setPwMsg(err.message);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Suppression list */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Suppression List</div>
        <div style={styles.controlNote}>These company names are permanently excluded from all outreach.</div>
        <textarea
          value={pasteText}
          onChange={e => setPasteText(e.target.value)}
          rows={4}
          placeholder="Paste company names, one per line"
          style={{ ...styles.input, width: '100%', marginTop: 10, resize: 'vertical' }}
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button onClick={addSuppression} style={styles.primaryBtn}>Add to suppression list</button>
          <label style={{ ...styles.secondaryBtn, display: 'inline-flex', alignItems: 'center' }}>
            Upload CSV
            <input type="file" accept=".csv,.txt" onChange={handleFileUpload} style={{ display: 'none' }} />
          </label>
        </div>
        {suppList.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
            {suppList.map(name => (
              <span key={name} style={styles.chip}>
                {name}
                <button onClick={() => removeSuppression(name)} style={styles.chipX}>&times;</button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Account info */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Account Info</div>
        <div style={{ marginTop: 8 }}>
          <Field label="Company" value={settings?.company_name} />
          <Field label="Email" value={settings?.email} />
          <Field label="Status" value={settings?.status} />
        </div>
      </div>

      {/* Change password */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Change Password</div>
        <form onSubmit={changePassword} style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input type="password" placeholder="Current password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} style={styles.input} required />
          <input type="password" placeholder="New password" value={newPw} onChange={e => setNewPw(e.target.value)} style={styles.input} required />
          <button type="submit" style={styles.primaryBtn}>Change password</button>
          {pwMsg && <div style={{ fontSize: 13, color: pwMsg.includes('success') ? colors.cactus : colors.mutedred }}>{pwMsg}</div>}
        </form>
      </div>

      {/* Wire transfer info */}
      {wireInfo && (
        <div style={styles.controlCard}>
          <div style={styles.controlLabel}>Wire Transfer Instructions</div>
          <div style={{ marginTop: 8 }}>
            <Field label="Bank" value={wireInfo.bank_name} />
            <Field label="Routing" value={wireInfo.routing_number} />
            <Field label="Account" value={wireInfo.account_number} />
            <Field label="Account Name" value={wireInfo.account_name} />
            <Field label="Memo" value={wireInfo.memo_format} />
          </div>
        </div>
      )}

      {/* Invoice history */}
      <div style={styles.controlCard}>
        <div style={styles.controlLabel}>Invoice History</div>
        <table style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Amount</th>
              <th>Due</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map(inv => (
              <tr key={inv.id}>
                <td>{new Date(inv.created_at).toLocaleDateString()}</td>
                <td style={{ color: colors.cactus, fontWeight: 600 }}>${(inv.amount_cents / 100).toFixed(2)}</td>
                <td>{inv.due_date}</td>
                <td style={{ textTransform: 'capitalize', color: inv.status === 'paid' ? colors.cactus : inv.status === 'overdue' ? colors.mutedred : colors.gray }}>{inv.status}</td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr><td colSpan={4} style={{ textAlign: 'center', color: colors.gray, padding: 16 }}>No invoices</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f3f4f6' }}>
      <span style={{ fontSize: 13, color: colors.enchantedeve }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 500, color: colors.bark }}>{value || 'N/A'}</span>
    </div>
  );
}

const styles = {
  tabRow: { display: 'flex', gap: 0, borderBottom: '1px solid #e5e7eb', marginBottom: 24 },
  tab: { background: 'none', padding: '10px 20px', fontSize: 14, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' },
  content: { maxWidth: 720 },
  desc: { fontSize: 14, color: colors.enchantedeve, marginBottom: 14 },
  controlCard: {
    background: colors.white,
    borderRadius: 10,
    padding: '20px 24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  controlLabel: { fontSize: 15, fontWeight: 700, color: colors.bark },
  controlNote: { fontSize: 13, color: colors.gray, marginTop: 4 },
  toggle: {
    width: 48, height: 26, borderRadius: 13, padding: 2,
    display: 'flex', alignItems: 'center', border: 'none', cursor: 'pointer', transition: 'background 0.2s',
  },
  toggleDot: {
    width: 22, height: 22, borderRadius: '50%', background: colors.white, transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
  },
  input: { padding: '10px 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 13, outline: 'none' },
  select: { padding: '8px 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 13, background: colors.white },
  primaryBtn: {
    background: colors.bloom, color: colors.white, padding: '8px 20px', borderRadius: 6,
    fontSize: 13, fontWeight: 600, border: 'none', cursor: 'pointer',
  },
  secondaryBtn: {
    background: colors.trimwhite, color: colors.bark, padding: '8px 20px', borderRadius: 6,
    fontSize: 13, fontWeight: 600, border: `1px solid #d1d5db`, cursor: 'pointer',
  },
  radioCard: {
    border: '2px solid #e5e7eb', borderRadius: 10, padding: '16px 20px', cursor: 'pointer', transition: 'border-color 0.15s',
  },
  radioHeader: { display: 'flex', alignItems: 'center', gap: 10 },
  radioDot: { width: 14, height: 14, borderRadius: '50%', flexShrink: 0 },
  emailPreview: {
    marginTop: 12, padding: 16, background: '#f9fafb', borderRadius: 8,
    fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', fontFamily: 'inherit', border: 'none', overflow: 'auto',
  },
  previewBox: {
    background: colors.white, border: '1px solid #e5e7eb', borderRadius: 10, padding: 20,
  },
  chip: {
    display: 'inline-flex', alignItems: 'center', gap: 4,
    background: '#f3f4f6', padding: '4px 10px', borderRadius: 16, fontSize: 12,
  },
  chipX: { background: 'none', border: 'none', fontSize: 14, color: colors.gray, cursor: 'pointer', padding: 0 },
};
