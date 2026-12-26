import crypto from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { rename, stat, unlink } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import * as ort from "onnxruntime-node";

export const MODEL_URL = process.env.RFDETR_MODEL_URL || "https://huggingface.co/imagingforgood/rfdetr-seg-nano-coco-onnx/resolve/main/model.onnx";
export const MODEL_SHA256 = process.env.RFDETR_MODEL_SHA256 || "c03620923d319de71fc756c8585e2585a5ecc6e3d4398cf298c8d2991ceb37c6";
const MODEL_PATH = process.env.RFDETR_MODEL_PATH || path.join(os.tmpdir(), "vision-ai-rfdetr-seg-nano.onnx");
const INPUT_SIZE = 312;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

export const COCO_LABELS = [
  "background_class","person","bicycle","car","motorcycle","airplane","bus","train","truck","boat",
  "traffic light","fire hydrant","unused_12","stop sign","parking meter","bench","bird","cat","dog","horse",
  "sheep","cow","elephant","bear","zebra","giraffe","unused_26","backpack","umbrella","unused_29",
  "unused_30","handbag","tie","suitcase","frisbee","skis","snowboard","sports ball","kite","baseball bat",
  "baseball glove","skateboard","surfboard","tennis racket","bottle","unused_45","wine glass","cup","fork",
  "knife","spoon","bowl","banana","apple","sandwich","orange","broccoli","carrot","hot dog","pizza",
  "donut","cake","chair","couch","potted plant","bed","unused_66","dining table","unused_68","unused_69",
  "toilet","unused_71","tv","laptop","mouse","remote","keyboard","cell phone","microwave","oven","toaster",
  "sink","refrigerator","unused_83","book","clock","vase","scissors","teddy bear","hair drier","toothbrush"
];

const sha256File = async (file) => {
  const hash = crypto.createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
};

async function ensureModel() {
  try {
    const info = await stat(MODEL_PATH);
    if (info.size === 122833543 && await sha256File(MODEL_PATH) === MODEL_SHA256) return MODEL_PATH;
    await unlink(MODEL_PATH).catch(() => undefined);
  } catch { /* Download below when the model is not cached. */ }

  const response = await fetch(MODEL_URL, { redirect: "follow", signal: AbortSignal.timeout(180000) });
  if (!response.ok || !response.body) throw new Error("RF-DETR model download failed (HTTP " + response.status + ").");
  const tempPath = MODEL_PATH + ".download";
  await unlink(tempPath).catch(() => undefined);
  const hash = crypto.createHash("sha256");
  const meter = new Transform({ transform(chunk, _encoding, callback) { hash.update(chunk); callback(null, chunk); } });
  await pipeline(Readable.fromWeb(response.body), meter, createWriteStream(tempPath, { flags: "wx" }));
  const digest = hash.digest("hex");
  const downloaded = await stat(tempPath);
  if (downloaded.size !== 122833543 || digest !== MODEL_SHA256) {
    await unlink(tempPath).catch(() => undefined);
    throw new Error("RF-DETR model integrity check failed; refusing to load unverified weights.");
  }
  await rename(tempPath, MODEL_PATH);
  return MODEL_PATH;
}

export function decodeDetections(outputs, imageWidth, imageHeight, threshold = 0.5, maxDetections = 100) {
  const dets = outputs.dets;
  const labels = outputs.labels;
  const masks = outputs.masks;
  if (!dets || !labels || !masks) throw new Error("The ONNX model did not return dets, labels and masks outputs.");
  const queries = labels.dims[1];
  const classes = labels.dims[2];
  const maskHeight = masks.dims[2];
  const maskWidth = masks.dims[3];
  if (dets.dims[1] !== queries || dets.dims[2] !== 4 || masks.dims[1] !== queries || classes !== 91) {
    throw new Error("Unexpected RF-DETR output tensor dimensions.");
  }
  const candidates = [];
  for (let q = 0; q < queries; q++) {
    for (let c = 0; c < classes; c++) {
      const logit = labels.data[q * classes + c];
      const score = 1 / (1 + Math.exp(-Math.max(-88, Math.min(88, logit))));
      if (score <= threshold || c === 0) continue;
      candidates.push({ query: q, classId: c, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, maxDetections).map((hit) => {
    const offset = hit.query * 4;
    const cx = dets.data[offset], cy = dets.data[offset + 1];
    const bw = dets.data[offset + 2], bh = dets.data[offset + 3];
    const clip = (v) => Math.max(0, Math.min(1, v));
    const box = [
      clip(cx - bw / 2) * imageWidth,
      clip(cy - bh / 2) * imageHeight,
      clip(cx + bw / 2) * imageWidth,
      clip(cy + bh / 2) * imageHeight
    ];
    const maskOffset = hit.query * maskHeight * maskWidth;
    const mask = Buffer.alloc(maskHeight * maskWidth);
    for (let i = 0; i < mask.length; i++) mask[i] = masks.data[maskOffset + i] > 0 ? 1 : 0;
    return {
      class_id: hit.classId,
      label: COCO_LABELS[hit.classId] || "class_" + hit.classId,
      score: Number(hit.score.toFixed(6)),
      bbox_xyxy: box.map((v) => Number(v.toFixed(2))),
      mask: { width: maskWidth, height: maskHeight, encoding: "uint8-base64", data: mask.toString("base64") }
    };
  });
}

export async function preprocessImage(imageBuffer) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length < 16 || imageBuffer.length > 8 * 1024 * 1024) {
    throw new Error("Image must be between 16 bytes and 8 MB.");
  }
  const pipeline = sharp(imageBuffer, { limitInputPixels: 20000000, failOn: "error" }).rotate();
  const metadata = await pipeline.metadata();
  if (!metadata.width || !metadata.height || metadata.width > 8192 || metadata.height > 8192) {
    throw new Error("Image dimensions are invalid or exceed 8192 × 8192.");
  }
  const { data } = await pipeline.resize(INPUT_SIZE, INPUT_SIZE, { fit: "fill", kernel: "linear" })
    .removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  if (data.length !== INPUT_SIZE * INPUT_SIZE * 3) throw new Error("Image preprocessing returned an invalid pixel buffer.");
  const tensor = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE);
  const plane = INPUT_SIZE * INPUT_SIZE;
  for (let i = 0; i < plane; i++) {
    tensor[i] = (data[i * 3] / 255 - MEAN[0]) / STD[0];
    tensor[plane + i] = (data[i * 3 + 1] / 255 - MEAN[1]) / STD[1];
    tensor[plane * 2 + i] = (data[i * 3 + 2] / 255 - MEAN[2]) / STD[2];
  }
  const swapped = metadata.orientation >= 5 && metadata.orientation <= 8;
  return { tensor, width: swapped ? metadata.height : metadata.width, height: swapped ? metadata.width : metadata.height };
}

let sessionPromise;
export async function getInferenceSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const modelPath = await ensureModel();
      const requestedThreads = Number(process.env.ORT_NUM_THREADS || 2);
      const threadCount = Number.isInteger(requestedThreads) ? Math.max(1, Math.min(2, requestedThreads)) : 2;
      const session = await ort.InferenceSession.create(modelPath, {
        executionProviders: ["cpu"],
        graphOptimizationLevel: "all",
        intraOpNumThreads: threadCount,
        interOpNumThreads: 1
      });
      const input = session.inputNames[0];
      if (!input || !["dets", "labels", "masks"].every((name) => session.outputNames.includes(name))) {
        await session.release();
        throw new Error("The downloaded ONNX model does not match the expected RF-DETR contract.");
      }
      return { session, input };
    })().catch((error) => { sessionPromise = undefined; throw error; });
  }
  return sessionPromise;
}

export async function runInference(imageBuffer, options = {}) {
  const threshold = Number(options.threshold ?? 0.5);
  const maxDetections = Number(options.maxDetections ?? 100);
  if (!Number.isFinite(threshold) || threshold < 0.05 || threshold > 0.95) throw new Error("threshold must be between 0.05 and 0.95.");
  if (!Number.isInteger(maxDetections) || maxDetections < 1 || maxDetections > 100) throw new Error("max_detections must be an integer from 1 to 100.");
  const started = performance.now();
  const image = await preprocessImage(imageBuffer);
  const { session, input } = await getInferenceSession();
  const tensor = new ort.Tensor("float32", image.tensor, [1, 3, INPUT_SIZE, INPUT_SIZE]);
  const outputs = await session.run({ [input]: tensor });
  const detections = decodeDetections(outputs, image.width, image.height, threshold, maxDetections);
  return {
    id: "rfdetr-seg-nano",
    object: "vision.inference",
    image: { width: image.width, height: image.height },
    data: detections,
    usage: { inference_ms: Math.round(performance.now() - started), detections: detections.length }
  };
}
