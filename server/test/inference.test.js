import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { decodeDetections, preprocessImage, runInference } from "../src/inference.js";

const tensor = (dims, data) => ({ dims, data });

test("decodes sparse COCO labels and mask data from RF-DETR outputs", () => {
  const dets = tensor([1, 2, 4], new Float32Array([0.5, 0.5, 0.4, 0.6, 0.25, 0.25, 0.2, 0.2]));
  const logits = new Float32Array(2 * 91).fill(-10);
  logits[1] = 3;
  logits[91 + 3] = 2;
  const masks = tensor([1, 2, 2, 2], new Float32Array([1, -1, 2, -2, -1, 1, -2, 2]));
  const result = decodeDetections({ dets, labels: tensor([1, 2, 91], logits), masks }, 640, 480, 0.5, 10);
  assert.equal(result.length, 2);
  assert.equal(result[0].class_id, 1);
  assert.equal(result[0].label, "person");
  assert.deepEqual(result[0].bbox_xyxy, [192, 96, 448, 384]);
  assert.equal(Buffer.from(result[0].mask.data, "base64").toString("hex"), "01000100");
  assert.equal(result[1].class_id, 3);
  assert.equal(result[1].label, "car");
});

test("filters below threshold and caps the number of detections", () => {
  const dets = tensor([1, 2, 4], new Float32Array([0.5, 0.5, 0.4, 0.4, 0.5, 0.5, 0.2, 0.2]));
  const logits = new Float32Array(182).fill(-10);
  logits[1] = 3;
  logits[92] = 2;
  const masks = tensor([1, 2, 1, 1], new Float32Array([1, 1]));
  const result = decodeDetections({ dets, labels: tensor([1, 2, 91], logits), masks }, 100, 100, 0.8, 1);
  assert.equal(result.length, 1);
  assert.equal(result[0].class_id, 1);
});

test("rejects an incompatible model tensor contract", () => {
  const dets = tensor([1, 1, 4], new Float32Array(4));
  const labels = tensor([1, 1, 80], new Float32Array(80));
  const masks = tensor([1, 1, 2, 2], new Float32Array(4));
  assert.throws(() => decodeDetections({ dets, labels, masks }, 10, 10), /dimensions/);
});

test("preprocesses image bytes into normalized NCHW tensor data", async () => {
  const png = await sharp({ create: { width: 2, height: 1, channels: 3, background: { r: 255, g: 0, b: 0 } } }).png().toBuffer();
  const result = await preprocessImage(png);
  assert.equal(result.width, 2);
  assert.equal(result.height, 1);
  assert.equal(result.tensor.length, 3 * 312 * 312);
  assert.ok(result.tensor[0] > 1.9 && result.tensor[0] < 2.0);
});

test("runs the pinned RF-DETR model on a known dog image", {
  skip: process.env.RUN_MODEL_INTEGRATION !== "1",
  timeout: 300000
}, async () => {
  const response = await fetch("https://media.roboflow.com/dog.jpg", { signal: AbortSignal.timeout(60000) });
  assert.equal(response.ok, true, "sample image must be reachable");
  const image = Buffer.from(await response.arrayBuffer());
  const result = await runInference(image, { threshold: 0.35, maxDetections: 100 });
  assert.equal(result.id, "rfdetr-seg-nano");
  assert.ok(result.image.width > 0 && result.image.height > 0);
  assert.ok(result.data.some((item) => item.class_id === 18 && item.label === "dog"), "expected at least one dog detection");
  assert.ok(result.data.every((item) => item.mask.width === 78 && item.mask.height === 78));
});
