import { FormEvent, lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { authClient, isAuthConfigured } from './auth';
import DeveloperDashboard from './components/DeveloperDashboard';

const CameraVision = lazy(() => import('./components/CameraVision'));
type Section = 'overview' | 'live' | 'developer';
type AuthMode = 'signin' | 'signup';
type AuthUser = { id: string; name?: string | null; email: string; image?: string | null };

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function AuthScreen({ onContinueLocal }: { onContinueLocal: () => void }) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      const result = await action() as { error?: { message?: string } | null; data?: { redirect?: boolean } } | undefined;
      if (result?.error) throw new Error(result.error.message || 'Authentication failed.');
      if (result?.data?.redirect) return;
      window.location.assign('/');
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const client = authClient;
    if (!client) return;
    if (mode === 'signup') {
      void run(() => client.signUp.email({ name: name.trim(), email: email.trim(), password }));
    } else {
      void run(() => client.signIn.email({ email: email.trim(), password }));
    }
  };

  const github = () => {
    const client = authClient;
    if (!client) return;
    void run(() => client.signIn.social({ provider: 'github', callbackURL: window.location.origin }));
  };

  return (
    <div className="auth">
      <section className="auth-box">
        <div className="logo"><img src="/logo.svg" alt="VISION AI" /></div>
        <small>VISION AI · DEVELOPER PLATFORM</small>
        <h1>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h1>
        <p>Sign in to manage your inference API keys, projects and usage.</p>
        {!isAuthConfigured && <div className="error">Authentication is not configured in this deployment yet. Add VITE_NEON_AUTH_URL to the Vercel project environment variables.</div>}
        {error && <div className="error" role="alert">{error}</div>}
        <button className="oauth-button" type="button" onClick={github} disabled={busy || !authClient}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.53v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.24-1.62-1.24-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 .1.77 2.19 3.42 1.56.1-.72.4-1.21.7-1.49-2.48-.28-5.09-1.24-5.09-5.53 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.45 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.3-2.61 5.24-5.1 5.52.4.35.75 1.03.75 2.08V22c0 .29.2.63.77.52A11.1 11.1 0 0 0 12 .9Z"/></svg>
          Continue with GitHub
        </button>
        <div className="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div>
        <form onSubmit={submit}>
          {mode === 'signup' && <label>Full name<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} placeholder="Your name" required minLength={2} /></label>}
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required /></label>
          <label>Password<input type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" required minLength={8} /></label>
          <button className="primary" type="submit" disabled={busy || !authClient}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        </form>
        <div className="switch">
          {mode === 'signin' ? "Don't have an account?" : 'Already have an account?'}
          <button className="link" type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); }}>
            {mode === 'signin' ? 'Create account' : 'Sign in'}
          </button>
        </div>
        <button className="local-mode" type="button" onClick={onContinueLocal}>Continue with local camera mode</button>
        <footer>AUTHENTICATED BY NEON · MANAGED BETTER AUTH</footer>
      </section>
    </div>
  );
}

function Workspace({ user, onSignOut }: { user: AuthUser | null; onSignOut?: () => void }) {
  const [section, setSection] = useState<Section>('overview');

  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <img src="/logo.svg" alt="" aria-hidden="true" />
          <span>VISION <i>AI</i></span>
        </div>
        <div className="workspace">● {user ? user.name || user.email : 'This device'}</div>
        <small>{user ? 'DEVELOPER WORKSPACE' : 'LOCAL WORKSPACE'}</small>
        <nav>
          <button className={section === 'overview' ? 'selected' : ''} onClick={() => setSection('overview')}>◈ Overview</button>
          <button className={section === 'live' ? 'selected' : ''} onClick={() => setSection('live')}>▣ Live vision <em>LOCAL</em></button>
          {user && <button className={section === 'developer' ? 'selected' : ''} onClick={() => setSection('developer')}>⌘ API platform</button>}
        </nav>
        {user ? <button className="signout" onClick={onSignOut}>Sign out</button> : <div className="privacy-note">Browser-only mode<br/>No account required</div>}
      </aside>
      <main className="dashboard">
        <header>
          <div><small>{section === 'overview' ? 'OVERVIEW' : section === 'live' ? 'LIVE VISION' : 'DEVELOPER PLATFORM'}</small><h1>{section === 'overview' ? 'Vision dashboard' : section === 'live' ? 'Live camera analysis' : 'API keys & usage'}</h1></div>
          <span>{user ? user.email : 'Local processing'}</span>
        </header>
        {section === 'developer' && user ? <DeveloperDashboard getToken={async () => {
          if (!authClient) throw new Error('Authentication is not configured.');
          const result = await authClient.token();
          const token = result.data?.token;
          if (!token) throw new Error('Your session token could not be refreshed. Please sign in again.');
          return token;
        }} /> : section === 'overview' ? (
          <>
            <h2>{user ? 'Developer workspace' : 'Your vision workspace'}</h2>
            <p>{user ? 'Your VISION AI account is connected. Manage API credentials, monitor usage and connect your applications to hosted inference.' : 'Run real-time object segmentation directly on this device. No sign-in or cloud account is required.'}</p>
            {user && <section className="panel account-panel"><small>ACCOUNT</small><h3>Signed in successfully</h3><p>Authentication is handled by Neon Managed Better Auth. Your account is ready for the API dashboard.</p><div className="account-detail"><span>Account email</span><strong>{user.email}</strong></div></section>}
            <div className="stats">
              <article><small>PROCESSING</small><strong>Local</strong></article>
              <article><small>AI MODEL</small><strong>RF-DETR</strong></article>
              <article><small>DATA STORAGE</small><strong>{user ? 'Neon Auth' : 'None'}</strong></article>
            </div>
            <section className="panel">
              <small>PRIVACY STATUS</small><h3>Browser-based vision mode</h3>
              <p>Camera frames, segmentation and session statistics remain in this browser tab. Signing in does not turn on camera uploads or remote processing.</p>
              <ul>
                <li>Camera processing remains local to your device</li>
                <li>Hosted inference will use a separate API backend</li>
                <li>Neon PostgreSQL is the application database</li>
                <li>RF-DETR Seg Nano runs locally in your browser</li>
              </ul>
              <div className="overview-actions"><button className="primary compact" onClick={() => setSection('live')}>Open live vision</button>{user && <button className="secondary compact" onClick={() => setSection('developer')}>Manage API keys</button>}</div>
            </section>
          </>
        ) : <Suspense fallback={<div className="loading">VISION AI · Loading camera workspace…</div>}><CameraVision /></Suspense>}
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(Boolean(authClient));
  const [localMode, setLocalMode] = useState(false);

  const refreshSession = useCallback(async () => {
    if (!authClient) { setChecking(false); return; }
    try {
      const result = await authClient.getSession();
      setUser((result.data?.user as AuthUser | undefined) ?? null);
    } catch {
      setUser(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const onFocus = () => { if (document.visibilityState === 'visible') void refreshSession(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refreshSession]);

  const signOut = async () => {
    if (!authClient) return;
    await authClient.signOut();
    setUser(null);
    setLocalMode(false);
  };

  if (checking) return <div className="loading">VISION AI · Restoring your session…</div>;
  if (user) return <Workspace user={user} onSignOut={() => void signOut()} />;
  if (localMode) return <Workspace user={null} />;
  return <AuthScreen onContinueLocal={() => setLocalMode(true)} />;
}
