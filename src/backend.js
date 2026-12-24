import * as tf from "@tensorflow/tfjs";

// setBackend can resolve false. Calling ready() then retries the failed backend.
export async function initBackend() {
  try {
    if (tf.env().getBool("HAS_WEBGL") && await tf.setBackend("webgl")) {
      await tf.ready();
      return;
    }
  } catch {
    // A GPU context can become unavailable between detection and initialization.
  }
  if (!(await tf.setBackend("cpu"))) throw new Error("CPU backend unavailable");
  await tf.ready();
}
