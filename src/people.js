import { initBackend } from "./backend.js";
import * as tf from "@tensorflow/tfjs";
import * as cocoSsd from "@tensorflow-models/coco-ssd";

let model = null;
let loading = null;
let chain = Promise.resolve();

async function loadModel() {
  if (model) return model;
  if (!loading) {
    loading = (async () => {
      await initBackend();
      model = await cocoSsd.load({
        modelUrl: chrome.runtime.getURL("model/people/model.json")
      });
      return model;
    })().catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

function enqueue(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

async function detect(dataUrl) {
  const detector = await loadModel();
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: false });
    context.drawImage(bitmap, 0, 0);
    const detections = await detector.detect(canvas, 20, 0.25);
    const people = detections.filter((item) => item.class === "person");
    return {
      ok: true,
      count: people.length,
      score: people.reduce((max, item) => Math.max(max, item.score), 0)
    };
  } finally {
    bitmap.close();
  }
}

window.addEventListener("message", (event) => {
  if (event.source !== window.parent) return;
  const data = event.data || {};
  if (data.type !== "people-classify" || typeof data.id !== "number") return;
  enqueue(() => detect(data.dataUrl))
    .then((result) => window.parent.postMessage({ type: "people-result", id: data.id, result }, "*"))
    .catch((error) =>
      window.parent.postMessage(
        { type: "people-result", id: data.id, result: { ok: false, error: String(error && error.message || error) } },
        "*"
      )
    );
});

loadModel().then(
  () => window.parent.postMessage({ type: "people-ready", backend: tf.getBackend() }, "*"),
  (error) => window.parent.postMessage({ type: "people-failed", error: String(error && error.message || error) }, "*")
);
