import test from "node:test";
import assert from "node:assert/strict";
import { decodeDetections } from "../src/inference.js";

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
