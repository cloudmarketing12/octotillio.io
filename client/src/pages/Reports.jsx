import { useState, useEffect } from 'react';
import { apiGet } from '../api';
import { colors } from '../theme';

export default function Reports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet('/reports')
      .then(data => setReports(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: 32 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: colors.bark, marginBottom: 4 }}>
        Reports
      </h1>
      <p style={{ color: colors.enchantedeve, fontSize: 14, marginBottom: 24 }}>
        Weekly lead reports generated every Monday.
      </p>

      {loading ? (
        <p style={{ color: colors.gray }}>Loading...</p>
      ) : reports.length === 0 ? (
        <div style={styles.empty}>
          <p style={{ fontSize: 15, color: colors.enchantedeve }}>No reports yet.</p>
          <p style={{ fontSize: 13, color: colors.gray, marginTop: 4 }}>
            Your first report will be generated next Monday.
          </p>
        </div>
      ) : (
        <div style={styles.list}>
          {reports.map(r => (
            <div key={r.id} style={styles.row}>
              <div>
                <div style={styles.weekLabel}>Week of {formatDate(r.week_of)}</div>
                <div style={styles.generated}>Generated {formatDateTime(r.generated_at)}</div>
              </div>
              <a
                href={r.download_url}
                style={styles.downloadBtn}
                download
              >
                Download PDF
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
  });
}

function formatDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  });
}

const styles = {
  empty: {
    textAlign: 'center',
    padding: 48,
    background: colors.trimwhite,
    borderRadius: 10,
  },
  list: {
    background: colors.white,
    borderRadius: 10,
    border: `1px solid ${colors.trimwhite}`,
    overflow: 'hidden',
  },
  row: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 20px',
    borderBottom: `1px solid ${colors.trimwhite}`,
  },
  weekLabel: {
    fontSize: 14,
    fontWeight: 600,
    color: colors.bark,
  },
  generated: {
    fontSize: 12,
    color: colors.gray,
    marginTop: 2,
  },
  downloadBtn: {
    display: 'inline-block',
    padding: '8px 16px',
    background: colors.bloom,
    color: colors.white,
    fontSize: 13,
    fontWeight: 600,
    borderRadius: 6,
    textDecoration: 'none',
  },
};
