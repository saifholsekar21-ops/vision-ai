import { useEffect, useRef, useState } from 'react';
import type { Yolo } from 'yolo-onnx-web';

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

  // Blob assembles the streamed chunks without an additional JS copy loop.
  // This reduces temporary allocations for the ~123 MB model download.
  const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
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

export default function CameraVision() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<Yolo | null>(null);
  const frameRef = useRef<number | null>(null);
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
  const lastCompletedAt = useRef(0);
  const fpsAverage = useRef(0);
  const lastMemoryCheckAt = useRef(0);
  const modelLoadStartedAt = useRef(0);
  const runningRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const [detections, setDetections] = useState<DetectionItem[]>([]);
  const [engine, setEngine] = useState('Not initialized');
  const [savedEvents, setSavedEvents] = useState(0);
  const [inferenceMs, setInferenceMs] = useState(0);
  const [inferenceFps, setInferenceFps] = useState(0);
  const [memoryUsageMB, setMemoryUsageMB] = useState<number | null>(null);
  const [memoryMetricLabel, setMemoryMetricLabel] = useState('MEMORY');
  const [modelLoadMs, setModelLoadMs] = useState(0);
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
    setInferenceMs(0);
    setInferenceFps(0);
    setMemoryUsageMB(null);
    setMemoryMetricLabel('MEMORY');
    setModelLoadMs(0);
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

      // Cap capture resolution to limit camera decode and mask-compositing work.
      // The segmentation model itself consumes a 312px input.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 640, max: 640 },
          height: { ideal: 480, max: 480 },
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

      // Load the inference runtime and model directly in this browser.
      const runtimePromise = import('yolo-onnx-web');
      const modelBytesPromise = loadModelBytes(controller.signal, (percent) => {
        if (startToken === startTokenRef.current) setModelProgress(percent);
      });

      lastInferenceAt.current = 0;
      lastUiUpdateAt.current = 0;
      lastCompletedAt.current = 0;
      lastMemoryCheckAt.current = 0;
      fpsAverage.current = 0;
      averageInferenceMs.current = 0;
      setInferenceMs(0);
      setInferenceFps(0);
      setMemoryUsageMB(null);
      setMemoryMetricLabel('MEMORY');
      setModelLoadMs(0);
      modelLoadStartedAt.current = performance.now();

      setEngine('Initializing segmentation engine…');
      const [{ initializeOnnxRuntimeWeb, Yolo }, modelBytes] = await Promise.all([runtimePromise, modelBytesPromise]);
      if (startToken !== startTokenRef.current) return;

      await initializeOnnxRuntimeWeb({ wasmPaths: WASM_PATH });
      if (startToken !== startTokenRef.current) return;

      let model: Yolo;
      const gpu = (navigator as Navigator & {
        gpu?: { requestAdapter: () => Promise<unknown> };
      }).gpu;
      let supportsWebGPU = false;
      if (gpu) {
        try {
          supportsWebGPU = Boolean(await gpu.requestAdapter());
        } catch {
          supportsWebGPU = false;
        }
      }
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
      setModelLoadMs(Math.round(performance.now() - modelLoadStartedAt.current));
      setModelReady(true);
      setStarting(false);
      setEngine((current) => current.includes('WASM') ? current : 'RF-DETR Seg Nano · WebGPU');
      runningRef.current = true;

      // Adapt the inference cadence to the device instead of forcing a fixed 15 FPS.
      // deviceMemory is optional and is only used as a conservative scheduling hint.
      const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
      const hardwareThreads = navigator.hardwareConcurrency || 4;
      const baseInferenceInterval = deviceMemory <= 2 || hardwareThreads <= 4
        ? 150
        : deviceMemory <= 4 || hardwareThreads <= 6
          ? 100
          : 66;

      const drawLoop = async () => {
        const currentVideo = videoRef.current;
        const canvas = canvasRef.current;
        const activeModel = modelRef.current;
        if (!runningRef.current || !currentVideo || !canvas || !activeModel) return;

        const now = performance.now();
        const adaptiveInterval = Math.max(
          baseInferenceInterval,
          Math.min(1000, averageInferenceMs.current * 1.25),
        );
        const pageVisible = document.visibilityState === 'visible';
        if (pageVisible && !processingRef.current && currentVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            currentVideo.videoWidth > 0 && now - lastInferenceAt.current >= adaptiveInterval) {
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
              if (lastCompletedAt.current > 0) {
                const elapsed = completedAt - lastCompletedAt.current;
                if (elapsed > 0 && elapsed < 2000) {
                  const instantFps = 1000 / elapsed;
                  fpsAverage.current = fpsAverage.current === 0
                    ? instantFps
                    : fpsAverage.current * 0.75 + instantFps * 0.25;
                } else {
                  // Ignore long background-tab gaps so they do not distort live FPS.
                  fpsAverage.current = 0;
                }
              }
              lastCompletedAt.current = completedAt;

              // Prefer the browser's per-context memory estimate when available.
              // Fall back to Chromium's JS heap metric; neither reports GPU VRAM.
              if (completedAt - lastMemoryCheckAt.current >= 10000) {
                const perf = performance as Performance & {
                  measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
                  memory?: { usedJSHeapSize?: number };
                };
                lastMemoryCheckAt.current = completedAt;
                if (typeof perf.measureUserAgentSpecificMemory === 'function') {
                  void perf.measureUserAgentSpecificMemory().then(({ bytes }) => {
                    setMemoryUsageMB(Math.round(bytes / (1024 * 1024)));
                    setMemoryMetricLabel('TAB MEMORY');
                  }).catch(() => {
                    const used = perf.memory?.usedJSHeapSize;
                    setMemoryUsageMB(typeof used === 'number' ? Math.round(used / (1024 * 1024)) : null);
                    setMemoryMetricLabel('JS HEAP');
                  });
                } else {
                  const used = perf.memory?.usedJSHeapSize;
                  setMemoryUsageMB(typeof used === 'number' ? Math.round(used / (1024 * 1024)) : null);
                  setMemoryMetricLabel('JS HEAP');
                }
              }

              // Avoid re-rendering the whole camera workspace on every inference frame.
              if (completedAt - lastUiUpdateAt.current >= 500) {
                if (signature !== lastDetectionSignature.current) {
                  setDetections(next);
                  lastDetectionSignature.current = signature;
                }
                setInferenceMs(Math.round(averageInferenceMs.current));
                setInferenceFps(Math.round(fpsAverage.current * 10) / 10);
                lastUiUpdateAt.current = completedAt;
              }

              const currentLabels = new Set(next.map((item) => item.label));
              const newlyDetectedCount = [...currentLabels].filter((label) => !previousLabelsRef.current.has(label)).length;
              const newlyVisible = newlyDetectedCount > 0;
              if (newlyVisible && soundEnabledRef.current && completedAt - lastBuzzerAt.current >= 1400) {
                playDetectionTone();
                lastBuzzerAt.current = completedAt;
              }

              // Keep lightweight session statistics in memory only; nothing is sent to a server.
              if (newlyDetectedCount > 0) {
                savedEventCount.current += newlyDetectedCount;
                setSavedEvents(savedEventCount.current);
              }
              previousLabelsRef.current = currentLabels;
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
          <div className="performance-metrics">
            <div><small>INFERENCE FPS</small><strong>{inferenceFps > 0 ? inferenceFps.toFixed(1) : '—'}</strong></div>
            <div><small>LATENCY</small><strong>{inferenceMs > 0 ? `${inferenceMs} ms` : '—'}</strong></div>
            <div><small>{memoryMetricLabel}</small><strong>{memoryUsageMB !== null ? `${memoryUsageMB} MB` : 'N/A'}</strong></div>
            <div><small>MODEL READY</small><strong>{modelLoadMs > 0 ? `${(modelLoadMs / 1000).toFixed(1)} s` : '—'}</strong></div>
          </div>
          <p className="metrics-footnote">FPS counts completed inference cycles. Memory is a browser tab estimate where supported, otherwise JS heap; GPU VRAM is not exposed.</p>
          <p className="saved-events">{savedEvents} new object classes detected this session</p>
        </div>
        <div className="panel">
          <small>SEGMENTED OBJECTS</small>
          {detections.length === 0 ? <p className="empty-detections">No objects segmented in the current frame.</p> : (
            <ul className="detection-list">{detections.map((item, index) => <li key={`${item.label}-${index}`}><span>{item.label}</span><b>{Math.round(item.score * 100)}%</b></li>)}</ul>
          )}
        </div>
        <p className="privacy-note">Live segmentation and detection statistics stay in this browser. No camera frames or detection data are uploaded.</p>
      </aside>
    </section>
  );
}
