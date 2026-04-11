import { useState } from 'react';
import { supabase } from './supabaseClient';

const s = {
  container: { display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: '#0f0f0f', color: '#fff', padding: '0 20px', fontFamily: "'Inter', sans-serif" },
  card: { background: '#1a1a1a', padding: '32px', borderRadius: '16px', width: '100%', maxWidth: '380px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' },
  title: { fontSize: '24px', fontWeight: 700, marginBottom: '8px', textAlign: 'center' as const },
  subtitle: { fontSize: '14px', color: '#888', marginBottom: '24px', textAlign: 'center' as const },
  label: { fontSize: '12px', color: '#777', marginBottom: '6px', display: 'block', fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.5px' },
  input: { background: '#252525', border: '1px solid #333', borderRadius: '8px', color: '#fff', padding: '12px', fontSize: '14px', width: '100%', boxSizing: 'border-box' as const, marginBottom: '16px', outline: 'none' },
  btn: (c = '#4ade80') => ({ background: c, color: '#000', border: 'none', borderRadius: '8px', padding: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', width: '100%', marginBottom: '12px', transition: 'opacity 0.2s' }),
  link: { fontSize: '13px', color: '#4ade80', cursor: 'pointer', textAlign: 'center' as const, display: 'block', textDecoration: 'none' },
  error: { color: '#f87171', fontSize: '13px', marginBottom: '16px', textAlign: 'center' as const, background: '#f8717111', padding: '10px', borderRadius: '8px', border: '1px solid #f8717133' },
  success: { color: '#4ade80', fontSize: '13px', marginBottom: '16px', textAlign: 'center' as const, background: '#4ade8011', padding: '10px', borderRadius: '8px', border: '1px solid #4ade8033' },
};

export default function Auth() {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage({ type: 'success', text: 'Check your email for the confirmation link!' });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'An error occurred' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={s.container}>
      <div style={s.card}>
        <div style={s.title}>Habit Tracker</div>
        <div style={s.subtitle}>{isSignUp ? 'Create an account to get started' : 'Sign in to your account'}</div>

        {message && (
          <div style={message.type === 'error' ? s.error : s.success}>
            {message.text}
          </div>
        )}

        <form onSubmit={handleAuth}>
          <label style={s.label}>Email Address</label>
          <input
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={s.input}
            required
          />

          <label style={s.label}>Password</label>
          <input
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={s.input}
            required
          />

          <button type="submit" disabled={loading} style={s.btn()}>
            {loading ? 'Processing...' : isSignUp ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <div
          onClick={() => {
            setIsSignUp(!isSignUp);
            setMessage(null);
          }}
          style={s.link}
        >
          {isSignUp ? 'Already have an account? Sign In' : "Don't have an account? Sign Up"}
        </div>
      </div>
    </div>
  );
}
