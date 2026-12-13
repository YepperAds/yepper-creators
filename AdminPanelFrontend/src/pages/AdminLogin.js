// pages/AdminLogin.js
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';
import { BASE } from '../utils/adminApi';

export default function AdminLogin() {
  const { login }       = useAdminAuth();
  const navigate        = useNavigate();
  const [ref,    setRef]    = useState('');
  const [cipher, setCipher] = useState('');
  const [error,  setError]  = useState('');
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  // Blinking cursor / animated dots
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 500);
    return () => clearInterval(id);
  }, []);
  const dots = '.'.repeat(tick % 4);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/admin/init`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ ref: ref.trim(), token: cipher }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.code || 'REJECTED');
      login(cipher, ref.trim());
      navigate('/');
    } catch (err) {
      setError(`ERR_${err.message || 'NODE_AUTH'} — Authentication parameters rejected.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.page}>
      {/* Subtle grid overlay */}
      <div style={styles.grid} />

      {/* Scanline overlay */}
      <div style={styles.scanlines} />

      <div style={styles.card}>
        {/* Top status bar */}
        <div style={styles.statusBar}>
          <span style={styles.statusDot} />
          <span style={{ color: 'rgba(232,71,43,0.7)', fontSize: 10, letterSpacing: 2 }}>
            YEPPER ADMIN
          </span>
          <span style={{ marginLeft: 'auto', color: '#a1a1aa', fontSize: 10 }}>
            {new Date().toISOString().slice(0, 19).replace('T', ' ')}
          </span>
        </div>

        <div style={styles.header}>
          <div style={styles.title}>Welcome back</div>
          <div style={styles.subtitle}>
            Sign in to your admin workspace{dots}
          </div>
        </div>

        <div style={styles.divider} />

        <form onSubmit={handleSubmit} autoComplete="off">
          {/* Node ref ID */}
          <div style={{ marginBottom: 20 }}>
            <label style={styles.label}>Node ref ID</label>
            <div style={styles.inputWrapper}>
              <span style={styles.inputPrefix}>›</span>
              <input
                value={ref}
                onChange={e => setRef(e.target.value)}
                placeholder="ref_xxxxxxxx"
                required
                autoComplete="off"
                spellCheck={false}
                style={styles.input}
              />
            </div>
          </div>

          {/* Auth cipher (the secret key) */}
          <div style={{ marginBottom: 24 }}>
            <label style={styles.label}>
              Auth cipher
              <span style={{ marginLeft: 8, color: '#71717a', fontSize: 9, letterSpacing: 1 }}>
                [ENCRYPTED]
              </span>
            </label>
            <div style={styles.inputWrapper}>
              <span style={styles.inputPrefix}>›</span>
              <input
                type="password"
                value={cipher}
                onChange={e => setCipher(e.target.value)}
                placeholder="••••••••••••••••••••"
                required
                autoFocus
                autoComplete="new-password"
                style={styles.input}
              />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div style={styles.errorBox}>
              <span style={{ color: '#f87171', marginRight: 8 }}>✕</span>
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            style={{
              ...styles.btn,
              ...(loading ? styles.btnDisabled : styles.btnActive),
            }}
          >
            {loading
            ? `Authenticating${dots}`
            : 'Sign in'}
          </button>
        </form>

        {/* Footer */}
        <div style={styles.footer}>
          <span>ADMIN WORKSPACE</span>
          <span>·</span>
          <span>SECURE ACCESS</span>
        </div>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const MONO = 'Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
const GREEN = 'rgba(232,71,43,';

const styles = {
  page: {
    minHeight: '100vh',
    background: '#08080c',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: MONO,
    position: 'relative',
    overflow: 'auto',
    padding: 20,
  },
  grid: {
    position: 'fixed',
    inset: 0,
    // Flat design: grid texture removed.
    pointerEvents: 'none',
  },
  scanlines: {
    position: 'fixed',
    inset: 0,
    // Flat design: scanline texture removed.
    pointerEvents: 'none',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 12,
    background: '#14141b',
    padding: 'clamp(22px, 6vw, 34px)',
    boxShadow: '0 24px 70px rgba(0,0,0,0.32)',
    position: 'relative',
    zIndex: 1,
  },
  statusBar: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    paddingBottom: 12,
    borderBottom: '1px solid rgba(255,255,255,0.08)',
  },
  statusDot: {
    display: 'inline-block',
    width: 6,
    height: 6,
    borderRadius: '50%',
    background: GREEN + '0.9)',
    boxShadow: `0 0 10px ${GREEN}0.45)`,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    color: '#f4f4f5',
    fontFamily: '"Bricolage Grotesque", Inter, ui-sans-serif, system-ui, sans-serif',
    fontSize: 26,
    fontWeight: 700,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: {
    color: '#a1a1aa',
    fontSize: 13,
    letterSpacing: 0,
    minHeight: 16,
  },
  divider: {
    height: 1,
    background: 'rgba(255,255,255,0.08)',
    marginBottom: 24,
  },
  label: {
    display: 'block',
    color: '#a1a1aa',
    fontSize: 11,
    letterSpacing: 0.06,
    textTransform: 'uppercase',
    marginBottom: 8,
    fontFamily: MONO,
  },
  inputWrapper: {
    display: 'flex',
    alignItems: 'center',
    border: '1px solid rgba(255,255,255,0.09)',
    borderRadius: 8,
    background: '#1a1a22',
    transition: 'border-color 0.2s',
  },
  inputPrefix: {
    color: GREEN + '0.9)',
    fontSize: 16,
    paddingLeft: 12,
    paddingRight: 4,
    userSelect: 'none',
  },
  input: {
    flex: 1,
    background: 'transparent',
    border: 'none',
    outline: 'none',
    padding: '12px 12px 12px 4px',
    fontSize: 14,
    color: '#f4f4f5',
    fontFamily: MONO,
    letterSpacing: 0,
  },
  errorBox: {
    color: '#fca5a5',
    fontSize: 12,
    letterSpacing: 0.3,
    marginBottom: 18,
    padding: '9px 12px',
    background: 'rgba(239,68,68,0.1)',
    border: '1px solid rgba(239,68,68,0.24)',
    borderRadius: 8,
    fontFamily: MONO,
    lineHeight: 1.5,
  },
  btn: {
    width: '100%',
    border: 'none',
    borderRadius: 8,
    padding: '13px 16px',
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: 0,
    cursor: 'pointer',
    fontFamily: MONO,
    transition: 'all 0.2s',
  },
  btnActive: {
    background: '#e8472b',
    color: '#fff',
    border: '1px solid #e8472b',
    boxShadow: '0 8px 20px rgba(232,71,43,0.22)',
  },
  btnDisabled: {
    background: '#23232d',
    color: '#a1a1aa',
    border: '1px solid rgba(255,255,255,0.08)',
    cursor: 'not-allowed',
  },
  footer: {
    marginTop: 22,
    paddingTop: 14,
    borderTop: '1px solid rgba(255,255,255,0.08)',
    color: '#71717a',
    fontSize: 10,
    letterSpacing: 0.08,
    display: 'flex',
    gap: 8,
    justifyContent: 'center',
  },
};
