import { colors } from '../theme';

const statusColors = {
  new: { bg: '#FEF3C7', color: colors.bloom, label: 'New' },
  enriched: { bg: '#FDE8E0', color: colors.georgiaclay, label: 'Enriched' },
  queued: { bg: '#E0EBF0', color: colors.enchantedeve, label: 'Queued' },
  sent: { bg: '#F3F4F6', color: '#6B7280', label: 'Sent' },
  replied: { bg: '#DEF0D5', color: colors.cactus, label: 'Replied' },
  rejected: { bg: '#FEE2E2', color: colors.mutedred, label: 'Rejected' },
  // Client account statuses
  active: { bg: '#DEF0D5', color: colors.cactus, label: 'Active' },
  trial: { bg: '#FEF3C7', color: colors.amber, label: 'Trial' },
  suspended: { bg: '#FEE2E2', color: colors.mutedred, label: 'Suspended' },
  cancelled: { bg: '#F3F4F6', color: colors.gray, label: 'Cancelled' },
  // Invoice statuses
  pending: { bg: '#FEF3C7', color: colors.amber, label: 'Pending' },
  paid: { bg: '#DEF0D5', color: colors.cactus, label: 'Paid' },
  overdue: { bg: '#FEE2E2', color: colors.mutedred, label: 'Overdue' },
};

export default function StatusBadge({ status }) {
  const s = statusColors[status] || { bg: '#F3F4F6', color: '#6B7280', label: status };
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 10px',
      borderRadius: 10,
      fontSize: 12,
      fontWeight: 600,
      background: s.bg,
      color: s.color,
      textTransform: 'capitalize',
    }}>
      {s.label}
    </span>
  );
}
