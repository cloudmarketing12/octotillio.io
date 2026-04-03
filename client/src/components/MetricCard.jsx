import { colors } from '../theme';

export default function MetricCard({ label, value, accent = colors.bloom }) {
  return (
    <div style={{
      background: colors.white,
      borderRadius: 10,
      padding: '20px 24px',
      flex: 1,
      minWidth: 160,
      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    }}>
      <div style={{ fontSize: 12, color: colors.enchantedeve, fontWeight: 600, textTransform: 'uppercase', marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color: accent }}>
        {value}
      </div>
    </div>
  );
}
