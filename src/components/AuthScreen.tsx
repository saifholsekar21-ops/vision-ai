import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '../lib/supabase';

type AuthScreenProps = {
  recoveryMode?: boolean;
  onRecoveryComplete?: () => void;
};

export default function AuthScreen({ recoveryMode = false, onRecoveryComplete }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'recovery'>(recoveryMode ? 'recovery' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (recoveryMode) setMode('recovery');
  }, [recoveryMode]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'recovery') {
        if (password.length < 8) throw new Error('Use at least 8 characters for your new password.');
        if (password !== confirmPassword) throw new Error('The passwords do not match.');
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setMessage('Password updated successfully.');
        setPassword('');
        setConfirmPassword('');
        onRecoveryComplete?.();
        return;
      }

      if (mode === 'signup') {
        const { data, error: signupError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (signupError) throw signupError;
        if (!data.session) setMessage('Account created. Check your email to confirm, then sign in.');
        else setMessage('Account created.');
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
        if (loginError) throw loginError;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!email) {
      setError('Enter your email first.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (resetError) throw resetError;
      setMessage('If this account exists, a password reset email has been sent.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send the password reset email.');
    } finally {
      setBusy(false);
    }
  }

  const isRecovery = mode === 'recovery';

  return (
    <main className="auth">
      <div className="auth-box">
        <div className="logo">◉</div>
        <small>COMPUTER VISION WORKSPACE</small>
        <h1>VISION <i>AI</i></h1>
        <h2>{isRecovery ? 'Set a new password' : mode === 'login' ? 'Sign in to your workspace' : 'Create your account'}</h2>
        <p>{isRecovery ? 'Choose a new password for your VISION AI account.' : 'Secure access to your vision workspace and detection history.'}</p>
        <form onSubmit={submit}>
          {mode === 'signup' && (
            <label>Full name<input required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></label>
          )}
          {!isRecovery && (
            <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
          )}
          <label>{isRecovery ? 'New password' : 'Password'}
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={isRecovery || mode === 'signup' ? 'new-password' : 'current-password'}
            />
          </label>
          {isRecovery && (
            <label>Confirm new password
              <input type="password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" />
            </label>
          )}
          {mode === 'login' && <button type="button" className="link forgot" onClick={() => void resetPassword()} disabled={busy}>Forgot password?</button>}
          {error && <div className="error">{error}</div>}
          {message && <div className="success">{message}</div>}
          <button className="primary" disabled={busy}>{busy ? 'Please wait…' : isRecovery ? 'Update password' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        {!isRecovery && (
          <div className="switch">
            {mode === 'login' ? 'New here?' : 'Already registered?'}
            {' '}
            <button className="link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setMessage(''); }}>
              {mode === 'login' ? 'Create account' : 'Sign in'}
            </button>
          </div>
        )}
        <footer>Authentication powered by Supabase</footer>
      </div>
    </main>
  );
}
