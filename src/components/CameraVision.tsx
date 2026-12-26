import { useEffect, useRef, useState } from 'react';
import { ObjectDetector } from '@mediapipe/tasks-vision';
import { supabase } from '../lib/supabase';

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite';
type DetectionItem = { label: string; score: number };

export default function CameraVision({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<ObjectDetector | null>(null);
  const frameRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const lastSavedByLabel = useRef(new Map<string, number>());
  const savedEventCount = useRef(0);
  const lastVideoTime = useRef(-1);
  const lastInferenceAt = useRef(0);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [detections, setDetections] = useState<DetectionItem[]>([]);
  const [engine, setEngine] = useState('Not initialized');
  const [savedEvents, setSavedEvents] = useState(0);

  function stopCamera() {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    detectorRef.current?.close();
    detectorRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);

    const sessionId = sessionIdRef.current;
    sessionIdRef.current = null;
    if (sessionId) {
      void supabase.from('detection_sessions').update({
        status: 'completed',
        ended_at: new Date().toISOString(),
        summary: { events_saved: savedEventCount.current, inference_provider: 'browser' },
      }).eq('id', sessionId);
    }
    setRunning(false);
    setDetections([]);
    setEngine('Stopped');
  }

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    detectorRef.current?.close();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    const sessionId = sessionIdRef.current;
    if (sessionId) {
      void supabase.from('detection_sessions').update({
        status: 'completed',
        ended_at: new Date().toISOString(),
        summary: { events_saved: savedEventCount.current, inference_provider: 'browser', ended_by: 'navigation' },
      }).eq('id', sessionId);
    }
  }, []);

  async function startCamera() {
    setError('');
    setStarting(true);
    savedEventCount.current = 0;
    setSavedEvents(0);
    lastSavedByLabel.current.clear();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires HTTPS and a browser that supports getUserMedia.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview is unavailable.');
      video.srcObject = stream;
      await video.play();

      const { data: existingSource, error: sourceLookupError } = await supabase
        .from('vision_sources')
        .select('id')
        .eq('workspace_id', workspaceId)
        .eq('name', 'Browser Camera')
        .limit(1)
        .maybeSingle();
      if (sourceLookupError) throw new Error(`Could not load camera source: ${sourceLookupError.message}`);

      let sourceId = existingSource?.id;
      if (!sourceId) {
        const { data: source, error: sourceError } = await supabase.from('vision_sources')
          .insert({
            workspace_id: workspaceId,
            name: 'Browser Camera',
            source_type: 'browser_camera',
            created_by: userId,
            metadata: { origin: 'web', label: stream.getVideoTracks()[0]?.label ?? 'Browser camera' },
          })
          .select('id')
          .single();
        if (sourceError) throw new Error(`Could not register camera source: ${sourceError.message}`);
        sourceId = source.id;
      }

      const { data: session, error: sessionError } = await supabase.from('detection_sessions')
        .insert({
          workspace_id: workspaceId,
          source_id: sourceId,
          started_by: userId,
          status: 'running',
          inference_provider: 'browser',
        })
        .select('id')
        .single();
      if (sessionError) throw new Error(`Could not start detection session: ${sessionError.message}`);
      sessionIdRef.current = session.id;

      let detector: ObjectDetector;
      try {
        detector = await ObjectDetector.createFromOptions({
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          scoreThreshold: 0.25,
          maxResults: 30,
        });
        setEngine('MediaPipe · GPU');
      } catch {
        detector = await ObjectDetector.createFromOptions({
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          scoreThreshold: 0.25,
          maxResults: 30,
        });
        setEngine('MediaPipe · CPU');
      }
      detectorRef.current = detector;
      setRunning(true);

      const drawLoop = () => {
        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;
        const activeDetector = detectorRef.current;
        if (!currentVideo || !canvas || !activeDetector) return;
        const context = canvas.getContext('2d');
        if (context && currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            currentVideo.videoWidth > 0 && currentVideo.currentTime !== lastVideoTime.current) {
          const now = performance.now();
          if (now - lastInferenceAt.current >= 90) {
            lastVideoTime.current = currentVideo.currentTime;
            lastInferenceAt.current = now;
            const result = activeDetector.detectForVideo(currentVideo, now);
            if (canvas.width !== currentVideo.videoWidth || canvas.height !== currentVideo.videoHeight) {
              canvas.width = currentVideo.videoWidth;
              canvas.height = currentVideo.videoHeight;
            }
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.lineWidth = Math.max(2, canvas.width / 640);
            context.font = `600 ${Math.max(13, canvas.width / 55)}px sans-serif`;
            const next: DetectionItem[] = [];
            const sessionId = sessionIdRef.current;
            for (const detection of result.detections) {
              const box = detection.boundingBox;
              const category = detection.categories[0];
              if (!box || !category) continue;
              const label = category.categoryName || 'Object';
              const score = category.score ?? 0;
              next.push({ label, score });
              context.strokeStyle = '#b8f36b';
              context.fillStyle = '#b8f36b';
              context.strokeRect(box.originX, box.originY, box.width, box.height);
              const text = `${label} ${Math.round(score * 100)}%`;
              const textWidth = context.measureText(text).width;
              const textY = Math.max(22, box.originY - 8);
              context.fillRect(box.originX, textY - 21, textWidth + 14, 25);
              context.fillStyle = '#10160c';
              context.fillText(text, box.originX + 7, textY - 4);

              const lastSaved = lastSavedByLabel.current.get(label) ?? 0;
              if (sessionId && now - lastSaved >= 10000) {
                lastSavedByLabel.current.set(label, now);
                void supabase.from('detection_events').insert({
                  workspace_id: workspaceId,
                  session_id: sessionId,
                  source_id: sourceId,
                  created_by: userId,
                  event_type: 'object_detected',
                  object_class: label,
                  label,
                  confidence: score,
                  bounding_box: { x: box.originX, y: box.originY, width: box.width, height: box.height },
                  attributes: { inference_provider: 'browser', model: 'efficientdet_lite0' },
                }).then(({ error: eventError }) => {
                  if (eventError) setError(`Detection was not saved: ${eventError.message}`);
                  else {
                    savedEventCount.current += 1;
                    setSavedEvents(savedEventCount.current);
                  }
                });
              }
            }
            setDetections(next);
          }
        }
        frameRef.current = requestAnimationFrame(drawLoop);
      };
      frameRef.current = requestAnimationFrame(drawLoop);
    } catch (cause) {
      stopCamera();
      setError(cause instanceof Error ? cause.message : 'Unable to start camera vision.');
    } finally {
      setStarting(false);
    }
  }

  return (
    <section className="vision-layout">
      <div className="vision-main panel">
        <div className="vision-toolbar">
          <div><small>CAMERA INPUT</small><h2>Live object detection · broad categories</h2></div>
          <span className={running ? 'live-indicator active' : 'live-indicator'}>{running ? 'LIVE' : 'IDLE'}</span>
        </div>
        <div className="camera-stage">
          <video ref={videoRef} muted playsInline />
          <canvas ref={canvasRef} />
          {!running && <div className="camera-placeholder"><span>◉</span><strong>Camera is off</strong><p>Start the camera to run on-device object detection.</p></div>}
        </div>
        {error && <div className="error camera-error">{error}</div>}
        <div className="camera-actions">
          {!running ? <button className="primary" onClick={() => void startCamera()} disabled={starting}>{starting ? 'Loading vision model…' : 'Start camera'}</button> : <button className="stop-button" onClick={stopCamera}>Stop camera</button>}
          <span>Camera permission is requested only after you press Start.</span>
        </div>
      </div>
      <aside className="vision-side">
        <div className="panel">
          <small>DETECTION SUMMARY</small>
          <div className="detection-total">{detections.length}</div>
          <p>Objects detected in the latest frame · category labels only</p>
          <div className="engine-label">INFERENCE ENGINE</div>
          <strong className="engine-value">{engine}</strong>
          <p className="saved-events">{savedEvents} event records saved in this session</p>
        </div>
        <div className="panel">
          <small>VISIBLE OBJECTS</small>
          {detections.length === 0 ? <p className="empty-detections">No objects detected in the current frame.</p> : (
            <ul className="detection-list">{detections.map((item, index) => <li key={`${item.label}-${index}`}><span>{item.label}</span><b>{Math.round(item.score * 100)}%</b></li>)}</ul>
          )}
        </div>
        <p className="privacy-note">On-device processing: camera frames stay in this browser. Detection metadata is saved to your private workspace. The MediaPipe model and WebAssembly runtime are downloaded from their public hosting endpoints.</p>
      </aside>
    </section>
  );
}