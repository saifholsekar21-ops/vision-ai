import { lazy, Suspense, useState } from 'react';

const CameraVision = lazy(() => import('./components/CameraVision'));
type Section = 'overview' | 'live';

export default function App() {
  const [section, setSection] = useState<Section>('overview');

  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <img src="/logo.svg" alt="" aria-hidden="true" />
          <span>VISION <i>AI</i></span>
        </div>
        <div className="workspace">● This device</div>
        <small>LOCAL WORKSPACE</small>
        <nav>
          <button className={section === 'overview' ? 'selected' : ''} onClick={() => setSection('overview')}>◈ Overview</button>
          <button className={section === 'live' ? 'selected' : ''} onClick={() => setSection('live')}>▣ Live vision <em>NEW</em></button>
        </nav>
        <div className="privacy-note">Browser-only mode<br/>No account · No backend</div>
      </aside>
      <main className="dashboard">
        <header>
          <div><small>{section === 'overview' ? 'OVERVIEW' : 'LIVE VISION'}</small><h1>{section === 'overview' ? 'Vision dashboard' : 'Live camera analysis'}</h1></div>
          <span>Local processing</span>
        </header>
        {section === 'overview' ? (
          <>
            <h2>Your vision workspace</h2>
            <p>Run real-time object segmentation directly on this device. No sign-in or cloud account is required.</p>
            <div className="stats">
              <article><small>PROCESSING</small><strong>Local</strong></article>
              <article><small>AI MODEL</small><strong>RF-DETR</strong></article>
              <article><small>DATA STORAGE</small><strong>None</strong></article>
            </div>
            <section className="panel">
              <small>PRIVACY STATUS</small><h3>Standalone browser app</h3>
              <p>Camera frames, segmentation and session statistics remain in this browser tab. VISION AI does not send them to a backend or store them in a cloud database.</p>
              <ul>
                <li>No Supabase or external account service</li>
                <li>No server-side inference API</li>
                <li>RF-DETR Seg Nano runs locally in your browser</li>
                <li>Model files are downloaded from Hugging Face on first use and cached by the browser when supported</li>
              </ul>
              <button className="primary compact" onClick={() => setSection('live')}>Open live vision</button>
            </section>
          </>
        ) : <Suspense fallback={<div className="loading">VISION AI · Loading camera workspace…</div>}><CameraVision /></Suspense>}
      </main>
    </div>
  );
}
