import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

const navItems = [
  { to: '/', label: 'Dashboard', icon: '◫' },
  { to: '/leads', label: 'My Leads', icon: '◉' },
  { to: '/campaigns', label: 'Campaign Stats', icon: '▤' },
  { to: '/reports', label: 'Reports', icon: '▧' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const trades = user?.trades || [];

  return (
    <aside style={styles.sidebar}>
      <div style={styles.logo}>Ocotillio</div>

      <nav style={styles.nav}>
        {navItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            style={({ isActive }) => ({
              ...styles.navItem,
              borderLeft: isActive ? `3px solid ${colors.bloom}` : '3px solid transparent',
              color: isActive ? colors.trimwhite : colors.desertsuede,
              background: isActive ? 'rgba(255,255,255,0.06)' : 'transparent',
            })}
          >
            <span style={{ marginRight: 10, fontSize: 16 }}>{item.icon}</span>
            {item.label}
          </NavLink>
        ))}
        {user?.role === 'admin' && (
          <NavLink
            to="/admin"
            style={({ isActive }) => ({
              ...styles.navItem,
              marginTop: 'auto',
              borderLeft: isActive ? `3px solid ${colors.sand}` : '3px solid transparent',
              color: isActive ? colors.sand : colors.desertsuede,
              background: isActive ? 'rgba(255,255,255,0.06)' : 'transparent',
            })}
          >
            <span style={{ marginRight: 10, fontSize: 16 }}>&#9881;</span>
            Admin Panel
          </NavLink>
        )}
      </nav>

      <div style={styles.bottom}>
        <div style={styles.companyName}>{user?.company_name}</div>
        <div style={styles.trades}>
          {trades.map(t => (
            <span key={t} style={styles.tradeBadge}>{t}</span>
          ))}
        </div>
        <button onClick={logout} style={styles.logoutBtn}>Log out</button>
      </div>
    </aside>
  );
}

const styles = {
  sidebar: {
    width: 240,
    minWidth: 240,
    height: '100vh',
    background: colors.bark,
    display: 'flex',
    flexDirection: 'column',
    position: 'fixed',
    left: 0,
    top: 0,
  },
  logo: {
    padding: '24px 20px 20px',
    fontSize: 22,
    fontWeight: 700,
    color: colors.trimwhite,
    letterSpacing: '-0.5px',
  },
  nav: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    paddingTop: 8,
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    padding: '10px 20px',
    fontSize: 14,
    fontWeight: 500,
    textDecoration: 'none',
    transition: 'all 0.15s',
  },
  bottom: {
    padding: '16px 20px',
    borderTop: '1px solid rgba(255,255,255,0.1)',
  },
  companyName: {
    color: colors.trimwhite,
    fontSize: 13,
    fontWeight: 600,
    marginBottom: 6,
  },
  trades: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: 12,
  },
  tradeBadge: {
    background: colors.bloom,
    color: colors.white,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 10,
    textTransform: 'capitalize',
  },
  logoutBtn: {
    background: 'transparent',
    color: colors.desertsuede,
    fontSize: 13,
    padding: '6px 0',
    width: '100%',
    textAlign: 'left',
  },
};
