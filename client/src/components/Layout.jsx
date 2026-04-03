import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { colors } from '../theme';

export default function Layout() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
      <main style={{
        marginLeft: 240,
        flex: 1,
        padding: '28px 32px',
        background: colors.trimwhite,
        minHeight: '100vh',
        overflowY: 'auto',
      }}>
        <Outlet />
      </main>
    </div>
  );
}
