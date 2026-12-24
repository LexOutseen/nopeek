import { initBackend } from "./backend.js";
import * as tf from "@tensorflow/tfjs";
import { load as loadNsfwModel } from "nsfwjs/core";
import { MobileNetV2Model } from "nsfwjs/models/mobilenet_v2";

import { MobileNetV2MidModel } from "nsfwjs/models/mobilenet_v2_mid";

let secondModel;
async function secondOpinion(canvas) {
  secondModel ??= loadNsfwModel("MobileNetV2Mid", {
    size: 224, type: "graph", modelDefinitions: [MobileNetV2MidModel]
  }).catch(error => { secondModel = null; throw error; });
  return topPredictions(await (await secondModel).classify(canvas, 5));
}

let nsfwModel = null;
let nsfwLoading = null;
let chain = Promise.resolve();

let peopleFrame = null;
let peopleFrameReady = null;
let peopleReady = false;
let peopleSeq = 0;
const peoplePending = new Map();

function report(status, extra = {}) {
  try {
    chrome.runtime.sendMessage({
      type: "ai-status",
      target: "np-background",
      status,
      backend: tf.getBackend(),
      ...extra
    });
  } catch {}
}

async function loadNsfw() {
  if (nsfwModel) return nsfwModel;
  if (!nsfwLoading) {
    nsfwLoading = (async () => {
      const started = performance.now();
      report("loading");
      await initBackend();
      nsfwModel = await loadNsfwModel("MobileNetV2", {
        size: 224,
        modelDefinitions: [MobileNetV2Model]
      });
      report("ready", { ms: Math.round(performance.now() - started) });
      return nsfwModel;
    })().catch((error) => {
      nsfwLoading = null;
      report("error", { error: String((error && error.message) || error) });
      throw error;
    });
  }
  return nsfwLoading;
}

function ensurePeopleFrame() {
  if (peopleFrameReady) return peopleFrameReady;
  peopleFrame = document.createElement("iframe");
  peopleFrame.src = chrome.runtime.getURL("people.html");
  peopleFrame.setAttribute("aria-hidden", "true");
  peopleFrame.style.cssText =
    "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0";
  document.body.appendChild(peopleFrame);

  peopleFrameReady = new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail(new Error("people-engine-timeout")), 60000);
    const onMessage = (event) => {
      if (!peopleFrame || event.source !== peopleFrame.contentWindow) return;
      const data = event.data || {};
      if (data.type === "people-ready") {
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        peopleReady = true;
        report("ready", { peopleReady: true });
        resolve(true);
      } else if (data.type === "people-failed") {
        fail(new Error(data.error || "people-engine-failed"));
      }
    };
    const fail = (error) => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      peopleReady = false;
      peopleFrameReady = null;
      if (peopleFrame) peopleFrame.remove();
      peopleFrame = null;
      report("error", { error: String((error && error.message) || error) });
      reject(error);
    };
    window.addEventListener("message", onMessage);
  });
  return peopleFrameReady;
}

window.addEventListener("message", (event) => {
  if (!peopleFrame || event.source !== peopleFrame.contentWindow) return;
  const data = event.data || {};
  if (data.type !== "people-result") return;
  const pending = peoplePending.get(data.id);
  if (!pending) return;
  peoplePending.delete(data.id);
  clearTimeout(pending.timer);
  pending.resolve(data.result);
});

async function detectPeople(dataUrl) {
  await ensurePeopleFrame();
  const id = ++peopleSeq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      peoplePending.delete(id);
      reject(new Error("people-timeout"));
    }, 60000);
    peoplePending.set(id, { resolve, reject, timer });
    peopleFrame.contentWindow.postMessage({ type: "people-classify", id, dataUrl }, "*");
  });
}

function enqueue(fn) {
  const run = chain.then(fn, fn);
  chain = run.catch(() => {});
  return run;
}

async function imageToCanvas({ url, dataUrl, maximum }) {
  let source = null;
  let objectUrl = null;
  if (dataUrl && /^data:image\//i.test(dataUrl)) {
    source = dataUrl;
  } else if (url && /^https?:\/\//i.test(url)) {
    // Credentials must stay out of image fetches: hosts like i.ytimg.com answer
    // with Access-Control-Allow-Origin: *, which the browser rejects when the
    // request is credentialed. The model only needs the pixels.
    const response = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      credentials: "omit",
      cache: "force-cache",
      referrerPolicy: "no-referrer-when-downgrade"
    });
    if (!response.ok) throw new Error(`image-fetch-${response.status}`);
    const blob = await response.blob();
    if (blob.size > 16000000) throw new Error("image-too-large");
    if (!blob.type.startsWith("image/")) throw new Error("not-an-image");
    objectUrl = URL.createObjectURL(blob);
    source = objectUrl;
  } else {
    throw new Error("unsupported-image-source");
  }

  let bitmap = null;
  try {
    const response = await fetch(source);
    const blob = await response.blob();
    if (blob.size > 16000000) throw new Error("image-too-large");
    bitmap = await createImageBitmap(blob);
    const width = bitmap.width;
    const height = bitmap.height;
    if (!width || !height) throw new Error("empty-image");
    const scale = Math.min(1, 640 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: false });
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const frames = [canvas];
    if (maximum && typeof ImageDecoder !== "undefined" && /^image\/(gif|webp|apng|png)$/i.test(blob.type)) {
      let decoder;
      try {
        decoder = new ImageDecoder({data:await blob.arrayBuffer(),type:blob.type,preferAnimation:true});
        await decoder.tracks.ready;
        const track = decoder.tracks.selectedTrack;
        if (track?.animated) {
          await decoder.completed;
          for (const index of new Set([Math.floor(track.frameCount/2),track.frameCount-1])) {
            if (index <= 0) continue;
            const {image} = await decoder.decode({frameIndex:index});
            try {
              const frame = canvas.cloneNode(false);
              frame.getContext("2d").drawImage(image,0,0,frame.width,frame.height);
              frames.push(frame);
            } finally { image.close(); }
          }
        }
      } catch { /* Unsupported animation formats retain the first frame. */ }
      finally { decoder?.close(); }
    }
    return frames;
  } finally {
    if (bitmap) bitmap.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function skinRatio(canvas) {
  const width = canvas.width;
  const height = canvas.height;
  if (!width || !height) return 0;
  const padX = Math.floor(width * 0.12);
  const padY = Math.floor(height * 0.1);
  const boxW = Math.max(1, width - padX * 2);
  const boxH = Math.max(1, height - padY * 2);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  let data;
  try {
    data = context.getImageData(padX, padY, boxW, boxH).data;
  } catch {
    return 0;
  }
  const step = 2;
  let skin = 0;
  let total = 0;
  for (let y = 0; y < boxH; y += step) {
    const row = y * boxW * 4;
    for (let x = 0; x < boxW; x += step) {
      const i = row + x * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      total += 1;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (!(r > 70 && g > 34 && b > 18 && max - min > 12 && r > b && r > g)) continue;
      const cb = 128 - 0.168954 * r - 0.337862 * g + 0.506786 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (cb >= 74 && cb <= 133 && cr >= 130 && cr <= 178) skin += 1;
    }
  }
  return total ? Math.round((skin / total) * 1000) / 1000 : 0;
}

function topPredictions(predictions) {
  const wanted = ["Porn", "Hentai", "Sexy", "Drawing", "Neutral"];
  const out = {};
  for (const name of wanted) {
    const hit = predictions.find((item) => item.className === name);
    out[name] = hit ? Math.round(hit.probability * 1000) / 1000 : 0;
  }
  return out;
}

async function analyze(payload) {
  const started = performance.now();
  const wantNsfw = !!payload.wantNsfw;
  const wantPeople = !!payload.wantPeople;
  if (!wantNsfw && !wantPeople) throw new Error("nothing-to-detect");

  const frames = await imageToCanvas(payload);
  const result = { ok: true, ms: 0, backend: tf.getBackend() };

  result.frames = frames.length;
  for (const canvas of frames) {
    if (wantNsfw) {
      const model = await loadNsfw();
      const scores = topPredictions(await model.classify(canvas, 5));
      if (payload.maximum) {
        const second = await secondOpinion(canvas);
        result.secondModel = true;
        for (const key of Object.keys(scores)) {
          scores[key] = key === "Neutral" ? Math.min(scores[key],second[key]) : Math.max(scores[key],second[key]);
        }
      }
      result.nsfw ??= scores;
      for (const key of Object.keys(scores)) {
        result.nsfw[key] = key === "Neutral" ? Math.min(result.nsfw[key],scores[key]) : Math.max(result.nsfw[key],scores[key]);
      }
      result.skin = Math.max(result.skin || 0,skinRatio(canvas));
    }
    if (wantPeople) {
      const people = await detectPeople(canvas.toDataURL("image/jpeg", 0.86));
      if (!people?.ok) throw new Error(people?.error || "people-failed");
      if (!result.people || people.score > result.people.score) result.people = { count:people.count, score:people.score };
    }
  }
  result.ms = Math.round(performance.now() - started);
  return result;
}

function serializedWork(payload) {
  return enqueue(async () => {
    try {
      return await analyze(payload);
    } catch (error) {
      return {
        ok: false,
        error: String((error && error.message) || error),
        backend: tf.getBackend()
      };
    }
  });
}

async function warmup(payload) {
  const jobs = [];
  if (payload.wantNsfw !== false) jobs.push(loadNsfw());
  if (payload.wantPeople) jobs.push(ensurePeopleFrame());
  let error = "";
  const results = await Promise.allSettled(jobs);
  for (const item of results) {
    if (item.status === "rejected") error = String((item.reason && item.reason.message) || item.reason);
  }
  return {
    ok: !error,
    error: error || undefined,
    backend: tf.getBackend(),
    nsfwReady: !!nsfwModel,
    peopleReady
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== "np-offscreen") return;
  if (message.type === "classify") {
    serializedWork(message.payload || {}).then(sendResponse);
    return true;
  }
  if (message.type === "warmup") {
    warmup(message || {}).then(sendResponse, (error) =>
      sendResponse({ ok: false, error: String((error && error.message) || error) })
    );
    return true;
  }
  if (message.type === "status") {
    sendResponse({
      ready: !!nsfwModel,
      backend: tf.getBackend(),
      loading: !!nsfwLoading && !nsfwModel,
      peopleReady
    });
    return false;
  }
  return false;
});

loadNsfw().catch(() => {});
