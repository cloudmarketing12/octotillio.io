import { Outlet } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import { colors } from '../theme';

export default function AdminLayout() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <AdminSidebar />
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
