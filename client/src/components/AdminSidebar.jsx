import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

const navItems = [
  { to: '/admin', label: 'Clients', icon: '◫', end: true },
  { to: '/admin/clients/new', label: 'New Client', icon: '+', end: false },
  { to: '/admin/system', label: 'System Health', icon: '▤', end: false },
];

export default function AdminSidebar() {
  const { logout } = useAuth();

  return (
    <aside style={styles.sidebar}>
      <div style={styles.logoSection}>
        <div style={styles.logo}>Ocotillio</div>
        <span style={styles.adminBadge}>ADMIN</span>
      </div>

      <nav style={styles.nav}>
        {navItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            style={({ isActive }) => ({
              ...styles.navItem,
              borderLeft: isActive ? `3px solid ${colors.sand}` : '3px solid transparent',
              color: isActive ? colors.trimwhite : colors.desertsuede,
              background: isActive ? 'rgba(255,255,255,0.06)' : 'transparent',
            })}
          >
            <span style={{ marginRight: 10, fontSize: 16 }}>{item.icon}</span>
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div style={styles.bottom}>
        <NavLink to="/" style={styles.portalLink}>
          Back to Portal
        </NavLink>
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
  logoSection: {
    padding: '24px 20px 16px',
  },
  logo: {
    fontSize: 22,
    fontWeight: 700,
    color: colors.trimwhite,
    letterSpacing: '-0.5px',
    marginBottom: 6,
  },
  adminBadge: {
    display: 'inline-block',
    background: colors.sand,
    color: colors.bark,
    fontSize: 10,
    fontWeight: 700,
    padding: '2px 8px',
    borderRadius: 4,
    letterSpacing: '0.5px',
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
  portalLink: {
    display: 'block',
    color: colors.sand,
    fontSize: 13,
    fontWeight: 600,
    textDecoration: 'none',
    marginBottom: 10,
  },
  logoutBtn: {
    background: 'transparent',
    color: colors.desertsuede,
    fontSize: 13,
    padding: '6px 0',
    width: '100%',
    textAlign: 'left',
    border: 'none',
    cursor: 'pointer',
  },
};
