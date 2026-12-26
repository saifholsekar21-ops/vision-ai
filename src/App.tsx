import { lazy, Suspense, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import { useAuth } from './hooks/useAuth';
import AuthScreen from './components/AuthScreen';
import WorkspaceSetup from './components/WorkspaceSetup';
const CameraVision = lazy(() => import('./components/CameraVision'));
import type { Workspace } from './types/database';

type Section = 'overview' | 'live';

export default function App() {
  const { user, loading } = useAuth();
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [busy, setBusy] = useState(true);
  const [section, setSection] = useState<Section>('overview');
  const [counts, setCounts] = useState({ sources: 0, sessions: 0, events: 0 });
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'USER_UPDATED') setPasswordRecovery(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setWorkspace(null);
      setBusy(false);
      return;
    }
    let active = true;
    async function loadWorkspace() {
      setBusy(true);
      const { data, error } = await supabase.from('workspace_memberships')
        .select('workspace_id,workspaces(id,name,slug,created_by,created_at)')
        .eq('user_id', user!.id);
      if (error) {
        console.error('Workspace lookup failed:', error.message);
        if (active) setBusy(false);
        return;
      }
      const current = (data?.[0]?.workspaces ?? null) as unknown as Workspace | null;
      if (active) setWorkspace(current);
      if (current) {
        const [sources, sessions, events] = await Promise.all([
          supabase.from('vision_sources').select('id', { count: 'exact', head: true }).eq('workspace_id', current.id),
          supabase.from('detection_sessions').select('id', { count: 'exact', head: true }).eq('workspace_id', current.id),
          supabase.from('detection_events').select('id', { count: 'exact', head: true }).eq('workspace_id', current.id),
        ]);
        if (active) setCounts({ sources: sources.count ?? 0, sessions: sessions.count ?? 0, events: events.count ?? 0 });
      }
      if (active) setBusy(false);
    }
    void loadWorkspace();
    return () => { active = false; };
  }, [user]);

  if (passwordRecovery) {
    return <AuthScreen recoveryMode onRecoveryComplete={() => setPasswordRecovery(false)} />;
  }
  if (loading || (user && busy)) return <div className="loading">VISION AI · Loading secure workspace…</div>;
  if (!user) return <AuthScreen />;
  if (!workspace) return <WorkspaceSetup userId={user.id} />;

  return (
    <div className="shell">
      <aside>
        <div className="brand">◉ VISION <i>AI</i></div>
        <div className="workspace">● {workspace.name}</div>
        <small>WORKSPACE</small>
        <nav>
          <button className={section === 'overview' ? 'selected' : ''} onClick={() => setSection('overview')}>◈ Overview</button>
          <button className={section === 'live' ? 'selected' : ''} onClick={() => setSection('live')}>▣ Live vision <em>NEW</em></button>
          <button disabled title="Detection history is being built">◷ Detection history</button>
          <button disabled title="Workspace settings are being built">⚙ Settings</button>
        </nav>
        <button className="signout" onClick={() => void supabase.auth.signOut()}>↗ Sign out</button>
      </aside>
      <main className="dashboard">
        <header>
          <div><small>{section === 'overview' ? 'OVERVIEW' : 'LIVE VISION'}</small><h1>{section === 'overview' ? 'Vision dashboard' : 'Live camera analysis'}</h1></div>
          <span>{user.email}</span>
        </header>
        {section === 'overview' ? (
          <>
            <h2>Your vision workspace</h2>
            <p>Private workspace for camera sources, on-device detections and analysis sessions.</p>
            <div className="stats">
              <article><small>VIDEO SOURCES</small><strong>{counts.sources}</strong></article>
              <article><small>DETECTION SESSIONS</small><strong>{counts.sessions}</strong></article>
              <article><small>DETECTION EVENTS</small><strong>{counts.events}</strong></article>
            </div>
            <section className="panel">
              <small>INTEGRATION STATUS</small><h3>Workspace connected</h3>
              <p>Supabase Auth and workspace-scoped database access are connected. Live segmentation runs locally in your browser; camera frames are not uploaded.</p>
              <ul>
                <li>Supabase Auth · Connected</li><li>Workspace membership · Connected</li><li>Tenant RLS · Enabled and previously verified</li>
                <li>Browser instance segmentation · RF-DETR Seg Nano</li><li>Detection sessions and events · Saved to Supabase</li>
              </ul>
              <button className="primary compact" onClick={() => setSection('live')}>Open live vision</button>
            </section>
          </>
        ) : <Suspense fallback={<div className="loading">VISION AI · Loading camera workspace…</div>}><CameraVision workspaceId={workspace.id} userId={user.id} /></Suspense>}
      </main>
    </div>
  );
}