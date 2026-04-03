import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.page}>
      <form onSubmit={handleSubmit} style={styles.card}>
        <div style={styles.logo}>Ocotillio</div>
        <p style={styles.subtitle}>Client Portal</p>

        {error && <div style={styles.error}>{error}</div>}

        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          style={styles.input}
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          style={styles.input}
        />
        <button type="submit" disabled={loading} style={styles.btn}>
          {loading ? 'Signing in...' : 'Log in'}
        </button>
      </form>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: colors.trimwhite,
  },
  card: {
    background: colors.white,
    borderRadius: 12,
    padding: '40px 36px',
    width: 380,
    boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
    display: 'flex',
    flexDirection: 'column',
    gap: 16,
  },
  logo: {
    fontSize: 28,
    fontWeight: 700,
    color: colors.bark,
    textAlign: 'center',
    letterSpacing: '-0.5px',
  },
  subtitle: {
    textAlign: 'center',
    fontSize: 14,
    color: colors.enchantedeve,
    marginBottom: 8,
  },
  input: {
    padding: '12px 14px',
    borderRadius: 8,
    border: `1px solid #d1d5db`,
    fontSize: 14,
    outline: 'none',
  },
  btn: {
    padding: '12px',
    borderRadius: 8,
    background: colors.bloom,
    color: colors.white,
    fontSize: 15,
    fontWeight: 600,
    border: 'none',
    marginTop: 4,
  },
  error: {
    background: '#FEE2E2',
    color: colors.mutedred,
    padding: '8px 12px',
    borderRadius: 6,
    fontSize: 13,
  },
};
