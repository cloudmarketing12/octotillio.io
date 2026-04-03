import { useState, useEffect, useRef } from 'react';
import { apiGet } from '../api';
import { colors } from '../theme';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

const tradeColors = {
  electrical: colors.bloom,
  plumbing: colors.enchantedeve,
  hvac: colors.georgiaclay,
};

export default function CampaignStats() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  useEffect(() => {
    apiGet('/campaigns/stats').then(setData).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!data || !chartRef.current) return;

    if (chartInstance.current) chartInstance.current.destroy();

    const labels = data.trades[0]?.daily.map(d => {
      const date = new Date(d.date);
      return date.toLocaleDateString('en-US', { weekday: 'short' });
    }) || [];

    const datasets = data.trades.map(t => ({
      label: t.trade,
      data: t.daily.map(d => d.count),
      backgroundColor: tradeColors[t.trade] || colors.gray,
      borderRadius: 4,
    }));

    chartInstance.current = new Chart(chartRef.current, {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, padding: 16 } },
        },
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1 }, grid: { color: '#f3f4f6' } },
          x: { grid: { display: false } },
        },
      },
    });

    return () => { if (chartInstance.current) chartInstance.current.destroy(); };
  }, [data]);

  if (loading) return <div style={{ color: colors.gray, padding: 40 }}>Loading campaign stats...</div>;
  if (!data) return null;

  return (
    <div>
      <h1 style={styles.title}>Campaign Stats</h1>

      <div style={styles.cardRow}>
        {data.trades.map(t => (
          <div key={t.trade} style={styles.card}>
            <div style={styles.cardTrade}>
              <span style={{ ...styles.tradeDot, background: tradeColors[t.trade] || colors.gray }} />
              {t.trade}
            </div>
            <div style={styles.statRow}>
              <Stat label="Sent" value={t.sent} />
              <Stat label="Open Rate" value={`${Math.round(t.open_rate * 100)}%`} />
              <Stat label="Reply Rate" value={`${Math.round(t.reply_rate * 100)}%`} />
              <Stat label="Bounced" value={t.bounced} />
            </div>
          </div>
        ))}
      </div>

      <div style={styles.chartWrap}>
        <h2 style={styles.sectionTitle}>7-Day Email Volume</h2>
        <div style={{ height: 280 }}>
          <canvas ref={chartRef} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 20, fontWeight: 700, color: colors.bark }}>{value}</div>
      <div style={{ fontSize: 11, color: colors.enchantedeve, textTransform: 'uppercase', fontWeight: 600 }}>{label}</div>
    </div>
  );
}

const styles = {
  title: { fontSize: 22, fontWeight: 600, color: colors.bark, marginBottom: 24 },
  cardRow: { display: 'flex', gap: 16, marginBottom: 28, flexWrap: 'wrap' },
  card: {
    background: colors.white,
    borderRadius: 10,
    padding: '20px 24px',
    flex: 1,
    minWidth: 240,
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  cardTrade: {
    fontSize: 15,
    fontWeight: 700,
    color: colors.bark,
    marginBottom: 14,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    textTransform: 'capitalize',
  },
  tradeDot: { width: 10, height: 10, borderRadius: '50%', display: 'inline-block' },
  statRow: { display: 'flex', justifyContent: 'space-between', gap: 12 },
  chartWrap: {
    background: colors.white,
    borderRadius: 10,
    padding: 24,
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  sectionTitle: { fontSize: 15, fontWeight: 700, color: colors.bark, marginBottom: 16 },
};
