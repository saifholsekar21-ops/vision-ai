import { useEffect, useRef, useState } from 'react';
import type { Yolo } from 'yolo-onnx-web';
import { supabase } from '../lib/supabase';

const MODEL_URL = 'https://huggingface.co/imagingforgood/rfdetr-seg-nano-coco-onnx/resolve/main/model.onnx';
const WASM_PATH = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.30.0/dist/';
const MODEL_CACHE = 'vision-ai-model-v1';

async function loadModelBytes(signal: AbortSignal, onProgress: (percent: number) => void): Promise<Uint8Array> {
  let response: Response | undefined;
  try {
    if ('caches' in window) {
      const cache = await caches.open(MODEL_CACHE);
      response = (await cache.match(MODEL_URL)) ?? undefined;
    }
  } catch {
    // Private browsing or storage restrictions: continue with a normal network request.
  }

  if (!response) {
    response = await fetch(MODEL_URL, { signal, cache: 'force-cache' });
    if (!response.ok) throw new Error(`Could not download segmentation model: HTTP ${response.status}`);
    try {
      if ('caches' in window) {
        const cache = await caches.open(MODEL_CACHE);
        void cache.put(MODEL_URL, response.clone()).catch(() => undefined);
      }
    } catch {
      // The browser's HTTP cache remains available when Cache Storage is unavailable.
    }
  }

  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    onProgress(100);
    return bytes;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      if (signal.aborted) throw new DOMException('Model loading cancelled.', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        if (total > 0) onProgress(Math.min(99, Math.round((received / total) * 100)));
      }
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  onProgress(100);
  return bytes;
}
const COCO_LABELS = [
  "background_class",
  "person",
  "bicycle",
  "car",
  "motorcycle",
  "airplane",
  "bus",
  "train",
  "truck",
  "boat",
  "traffic light",
  "fire hydrant",
  "unused_12",
  "stop sign",
  "parking meter",
  "bench",
  "bird",
  "cat",
  "dog",
  "horse",
  "sheep",
  "cow",
  "elephant",
  "bear",
  "zebra",
  "giraffe",
  "unused_26",
  "backpack",
  "umbrella",
  "unused_29",
  "unused_30",
  "handbag",
  "tie",
  "suitcase",
  "frisbee",
  "skis",
  "snowboard",
  "sports ball",
  "kite",
  "baseball bat",
  "baseball glove",
  "skateboard",
  "surfboard",
  "tennis racket",
  "bottle",
  "unused_45",
  "wine glass",
  "cup",
  "fork",
  "knife",
  "spoon",
  "bowl",
  "banana",
  "apple",
  "sandwich",
  "orange",
  "broccoli",
  "carrot",
  "hot dog",
  "pizza",
  "donut",
  "cake",
  "chair",
  "couch",
  "potted plant",
  "bed",
  "unused_66",
  "dining table",
  "unused_68",
  "unused_69",
  "toilet",
  "unused_71",
  "tv",
  "laptop",
  "mouse",
  "remote",
  "keyboard",
  "cell phone",
  "microwave",
  "oven",
  "toaster",
  "sink",
  "refrigerator",
  "unused_83",
  "book",
  "clock",
  "vase",
  "scissors",
  "teddy bear",
  "hair drier",
  "toothbrush"
] as const;

type DetectionItem = { label: string; score: number };

export default function CameraVision({ workspaceId, userId }: { workspaceId: string; userId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<Yolo | null>(null);
  const frameRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const lastSavedByLabel = useRef(new Map<string, number>());
  const savedEventCount = useRef(0);
  const lastInferenceAt = useRef(0);
  const processingRef = useRef(false);
  const soundEnabledRef = useRef(false);
  const previousLabelsRef = useRef<Set<string>>(new Set());
  const lastBuzzerAt = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const startTokenRef = useRef(0);
  const startAbortRef = useRef<AbortController | null>(null);
  const lastUiUpdateAt = useRef(0);
  const lastDetectionSignature = useRef('');
  const runningRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [detections, setDetections] = useState<DetectionItem[]>([]);
  const [engine, setEngine] = useState('Not initialized');
  const [savedEvents, setSavedEvents] = useState(0);
  const [inferenceMs, setInferenceMs] = useState(0);
  const averageInferenceMs = useRef(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [modelProgress, setModelProgress] = useState(0);

  function playDetectionTone() {
    const audio = audioContextRef.current;
    if (!audio || audio.state !== 'running') return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(660, audio.currentTime + 0.11);
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, audio.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.15);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.16);
  }

  function toggleDetectionSound() {
    const enabled = !soundEnabledRef.current;
    soundEnabledRef.current = enabled;
    setSoundEnabled(enabled);
    if (enabled) previousLabelsRef.current.clear();
    if (!enabled) return;

    try {
      const audio = audioContextRef.current ?? new AudioContext();
      audioContextRef.current = audio;
      void audio.resume().then(() => playDetectionTone()).catch(() => {
        soundEnabledRef.current = false;
        setSoundEnabled(false);
        setError('The browser could not enable detection audio. Check your sound permissions.');
      });
    } catch {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      setError('This browser does not support detection audio.');
    }
  }

  function stopCamera() {
    startTokenRef.current += 1;
    startAbortRef.current?.abort();
    startAbortRef.current = null;
    runningRef.current = false;
    setStarting(false);
    setModelReady(false);
    setModelProgress(0);
    processingRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    const model = modelRef.current;
    modelRef.current = null;
    if (model) void model.dispose();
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
        summary: { events_saved: savedEventCount.current, inference_provider: 'browser', model: 'rfdetr_seg_nano' },
      }).eq('id', sessionId);
    }
    setRunning(false);
    setDetections([]);
    previousLabelsRef.current.clear();
    setEngine('Stopped');
  }

  useEffect(() => () => {
    runningRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    const model = modelRef.current;
    modelRef.current = null;
    if (model) void model.dispose();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (audioContextRef.current) void audioContextRef.current.close();
    const sessionId = sessionIdRef.current;
    if (sessionId) {
      void supabase.from('detection_sessions').update({
        status: 'completed',
        ended_at: new Date().toISOString(),
        summary: { events_saved: savedEventCount.current, inference_provider: 'browser', model: 'rfdetr_seg_nano', ended_by: 'navigation' },
      }).eq('id', sessionId);
    }
  }, []);

  async function startCamera() {
    const startToken = ++startTokenRef.current;
    const controller = new AbortController();
    startAbortRef.current?.abort();
    startAbortRef.current = controller;
    setError('');
    setStarting(true);
    setModelReady(false);
    setModelProgress(0);
    setEngine('Requesting camera permission…');
    savedEventCount.current = 0;
    setSavedEvents(0);
    lastSavedByLabel.current.clear();
    lastDetectionSignature.current = '';

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access requires HTTPS and a browser that supports getUserMedia.');
      }

      // Start with a lighter stream. The model internally resizes frames to 312px;
      // a 720p camera feed only increases preview and mask-rendering costs.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 640, max: 960 },
          height: { ideal: 480, max: 540 },
          frameRate: { ideal: 24, max: 30 },
        },
      });
      if (startToken !== startTokenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview is unavailable.');
      video.srcObject = stream;
      await video.play();
      if (startToken !== startTokenRef.current) return;

      // Reveal the camera immediately. Do not make the user wait for a 123 MB
      // model download before showing a working camera preview.
      runningRef.current = true;
      setRunning(true);
      setEngine('Camera ready · loading segmentation model…');

      // Begin the runtime-code and model downloads while Supabase registers
      // the camera session, so network waits overlap instead of stacking.
      const runtimePromise = import('yolo-onnx-web');
      const modelBytesPromise = loadModelBytes(controller.signal, (percent) => {
        if (startToken === startTokenRef.current) setModelProgress(percent);
      });

      const { data: existingSource, error: sourceLookupError } = await supabase
        .from('vision_sources')
        .select('id')
        .eq('workspace_id', workspaceId)
        .eq('name', 'Browser Camera')
        .limit(1)
        .maybeSingle();
      if (startToken !== startTokenRef.current) return;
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
        if (startToken !== startTokenRef.current) return;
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
      if (startToken !== startTokenRef.current) {
        void supabase.from('detection_sessions').update({
          status: 'completed',
          ended_at: new Date().toISOString(),
          summary: { events_saved: 0, inference_provider: 'browser', model: 'rfdetr_seg_nano', ended_by: 'cancelled_start' },
        }).eq('id', session.id);
        sessionIdRef.current = null;
        return;
      }

      lastInferenceAt.current = 0;
      lastUiUpdateAt.current = 0;
      averageInferenceMs.current = 0;
      setInferenceMs(0);

      setEngine('Initializing segmentation engine…');
      const [{ initializeOnnxRuntimeWeb, Yolo }, modelBytes] = await Promise.all([runtimePromise, modelBytesPromise]);
      if (startToken !== startTokenRef.current) return;

      await initializeOnnxRuntimeWeb({ wasmPaths: WASM_PATH });
      if (startToken !== startTokenRef.current) return;

      let model: Yolo;
      const supportsWebGPU = 'gpu' in navigator;
      try {
        model = await Yolo.create({
          model: modelBytes,
          modelVersion: 'RFDETR',
          modelType: 'Segmentation',
          labels: [...COCO_LABELS],
          imageResize: 'stretch',
          executionProviders: supportsWebGPU ? ['webgpu', 'wasm'] : ['wasm'],
          wasmPaths: WASM_PATH,
        });
        setEngine(supportsWebGPU ? 'RF-DETR Seg Nano · WebGPU preferred' : 'RF-DETR Seg Nano · WASM');
      } catch (gpuError) {
        if (!supportsWebGPU) throw gpuError;
        console.warn('WebGPU instance segmentation unavailable; retrying with WASM.', gpuError);
        if (startToken !== startTokenRef.current) return;
        model = await Yolo.create({
          model: modelBytes,
          modelVersion: 'RFDETR',
          modelType: 'Segmentation',
          labels: [...COCO_LABELS],
          imageResize: 'stretch',
          executionProviders: ['wasm'],
          wasmPaths: WASM_PATH,
        });
        setEngine('RF-DETR Seg Nano · WASM fallback');
      }
      if (startToken !== startTokenRef.current) {
        void model.dispose();
        return;
      }

      modelRef.current = model;
      setModelReady(true);
      setStarting(false);
      setEngine((current) => current.includes('WASM') ? current : 'RF-DETR Seg Nano · WebGPU');
      runningRef.current = true;

      const drawLoop = async () => {
        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;
        const activeModel = modelRef.current;
        if (!runningRef.current || !currentVideo || !canvas || !activeModel) return;

        const now = performance.now();
        if (!processingRef.current && currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            currentVideo.videoWidth > 0 && now - lastInferenceAt.current >= 66) {
          processingRef.current = true;
          lastInferenceAt.current = now;
          try {
            const inferenceStartedAt = performance.now();
            const results = await activeModel.RunSegmentation(currentVideo, 0.35, 0.5, 0.7);
            const duration = performance.now() - inferenceStartedAt;
            averageInferenceMs.current = averageInferenceMs.current === 0
              ? duration
              : averageInferenceMs.current * 0.8 + duration * 0.2;

            if (runningRef.current && modelRef.current === activeModel) {
              if (canvas.width !== currentVideo.videoWidth || canvas.height !== currentVideo.videoHeight) {
                canvas.width = currentVideo.videoWidth;
                canvas.height = currentVideo.videoHeight;
              }
              const context = canvas.getContext('2d');
              context?.clearRect(0, 0, canvas.width, canvas.height);
              activeModel.drawSegmentations(currentVideo, results, canvas, {
                segmentationRenderMode: 'mask',
                drawSource: false,
                drawSegmentationPixelMask: true,
                pixelMaskOpacity: 74,
                drawContour: true,
                contourThickness: 2,
                drawBoundingBoxes: false,
                drawLabel: true,
                drawConfidenceScore: true,
                drawLabelBackground: true,
                lineWidth: 2,
                font: '600 14px sans-serif',
                fontColor: '#f5ffe9',
                boundingBoxHexColors: ['#b8f36b'],
                resultOpacity: 0.22,
              });

              const next = results.map((item) => ({
                label: item.label.name,
                score: item.confidence,
              }));
              const signature = next.map((item) => `${item.label}:${Math.round(item.score * 100)}`).join('|');
              const completedAt = performance.now();
              // Avoid re-rendering the whole camera workspace on every inference frame.
              if (completedAt - lastUiUpdateAt.current >= 500) {
                if (signature !== lastDetectionSignature.current) {
                  setDetections(next);
                  lastDetectionSignature.current = signature;
                }
                setInferenceMs(Math.round(averageInferenceMs.current));
                lastUiUpdateAt.current = completedAt;
              }

              const currentLabels = new Set(next.map((item) => item.label));
              const newlyVisible = [...currentLabels].some((label) => !previousLabelsRef.current.has(label));
              if (newlyVisible && soundEnabledRef.current && completedAt - lastBuzzerAt.current >= 1400) {
                playDetectionTone();
                lastBuzzerAt.current = completedAt;
              }
              previousLabelsRef.current = currentLabels;

              const activeSessionId = sessionIdRef.current;
              for (const item of results) {
                const label = item.label.name;
                const lastSaved = lastSavedByLabel.current.get(label) ?? 0;
                if (!activeSessionId || completedAt - lastSaved < 10000) continue;
                lastSavedByLabel.current.set(label, completedAt);
                const polygonGroups = activeModel.extractSegmentationPolygons(item, {
                  imageWidth: currentVideo.videoWidth,
                  imageHeight: currentVideo.videoHeight,
                  maxPoints: 48,
                });
                const polygon = polygonGroups[0]?.slice(0, 48) ?? [];
                const box = item.boundingBox;
                void supabase.from('detection_events').insert({
                  workspace_id: workspaceId,
                  session_id: activeSessionId,
                  source_id: sourceId,
                  created_by: userId,
                  event_type: 'object_detected',
                  object_class: label,
                  label,
                  confidence: item.confidence,
                  bounding_box: {
                    x: box.left,
                    y: box.top,
                    width: box.right - box.left,
                    height: box.bottom - box.top,
                  },
                  attributes: {
                    inference_provider: 'browser',
                    model: 'rfdetr_seg_nano',
                    segmentation_polygon: polygon,
                  },
                }).then(({ error: eventError }) => {
                  if (eventError) setError(`Detection was not saved: ${eventError.message}`);
                  else {
                    savedEventCount.current += 1;
                    setSavedEvents(savedEventCount.current);
                  }
                });
              }
            }
          } catch (cause) {
            if (runningRef.current) setError(cause instanceof Error ? cause.message : 'Segmentation inference failed.');
          } finally {
            processingRef.current = false;
          }
        }
        if (runningRef.current) frameRef.current = requestAnimationFrame(() => void drawLoop());
      };
      frameRef.current = requestAnimationFrame(() => void drawLoop());
    } catch (cause) {
      const aborted = cause instanceof DOMException && cause.name === 'AbortError';
      if (!aborted && startToken === startTokenRef.current) {
        stopCamera();
        setError(cause instanceof Error ? cause.message : 'Unable to start camera vision.');
      }
    } finally {
      if (startToken === startTokenRef.current) setStarting(false);
    }
  }

  return (
    <section className="vision-layout">
      <div className="vision-main panel">
        <div className="vision-toolbar">
          <div><small>CAMERA INPUT</small><h2>Live instance segmentation</h2></div>
          <div className="toolbar-controls">
            <button type="button" className={soundEnabled ? 'sound-toggle enabled' : 'sound-toggle'} onClick={toggleDetectionSound} aria-pressed={soundEnabled}>
              {soundEnabled ? '♫ Detection sound on' : '♫ Detection sound off'}
            </button>
            <span className={running ? 'live-indicator active' : 'live-indicator'}>{running ? (modelReady ? 'LIVE' : 'CAMERA READY') : 'IDLE'}</span>
          </div>
        </div>
        <div className="camera-stage">
          <video ref={videoRef} muted playsInline />
          <canvas ref={canvasRef} />
          {!running && <div className="camera-placeholder"><span>◉</span><strong>Camera is off</strong><p>Start the camera to outline each detected object's visible shape.</p></div>}
        </div>
        {error && <div className="error camera-error">{error}</div>}
        <div className="camera-actions">
          {!running ? <button className="primary" onClick={() => void startCamera()} disabled={starting}>{starting ? 'Opening camera…' : 'Start camera'}</button> : <button className="stop-button" onClick={stopCamera}>Stop camera</button>}
          <span>RF-DETR segmentation runs locally in your browser. Camera frames are not uploaded.</span>
        </div>
      </div>
      <aside className="vision-side">
        <div className="panel">
          <small>DETECTION SUMMARY</small>
          <div className="detection-total">{detections.length}</div>
          <p>Individual object masks in the latest frame.</p>
          <div className="engine-label">INFERENCE ENGINE</div>
          <strong className="engine-value">{engine}</strong>{running && !modelReady && <p className="saved-events">Model download {modelProgress}% · first load can take a while; later loads use the browser cache.</p>}
          <p className="saved-events">{inferenceMs ? `Inference latency · ${inferenceMs} ms` : 'Inference latency · waiting for first frame'}</p>
          <p className="saved-events">{savedEvents} event records saved in this session</p>
        </div>
        <div className="panel">
          <small>SEGMENTED OBJECTS</small>
          {detections.length === 0 ? <p className="empty-detections">No objects segmented in the current frame.</p> : (
            <ul className="detection-list">{detections.map((item, index) => <li key={`${item.label}-${index}`}><span>{item.label}</span><b>{Math.round(item.score * 100)}%</b></li>)}</ul>
          )}
        </div>
        <p className="privacy-note">Live segmentation stays in this browser; only detection metadata and simplified contours are saved. Camera frames are never uploaded.</p>
      </aside>
    </section>
  );
}
