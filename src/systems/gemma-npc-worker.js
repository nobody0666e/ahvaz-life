// Runs Gemma away from the render thread so NPC dialogue does not freeze the game.
import { pipeline, env } from 'https://esm.sh/@huggingface/transformers@next';
const MODEL_ID = 'onnx-community/gemma-3-1b-it-ONNX';
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.numThreads = 1;
let generator = null, activeDevice = 'wasm', loading = null;
async function loadModel() {
  if (generator) return generator;
  if (loading) return loading;
  loading = (async () => {
    const progress_callback = event => self.postMessage({
      type: 'progress', status: event?.status || 'download', file: event?.file || '',
      progress: Number.isFinite(event?.progress) ? event.progress : null,
      loaded: Number.isFinite(event?.loaded) ? event.loaded : null,
      total: Number.isFinite(event?.total) ? event.total : null
    });
    if (self.navigator?.gpu) {
      try {
        generator = await pipeline('text-generation', MODEL_ID, { dtype: 'q4', device: 'webgpu', progress_callback });
        activeDevice = 'webgpu';
      } catch (error) {
        self.postMessage({ type: 'fallback', message: 'شتاب‌دهندهٔ گرافیکی در دسترس نبود؛ اجرای کم‌سرعت‌تر CPU امتحان می‌شود.', reason: String(error?.message || error).slice(0, 240) });
        generator = null;
      }
    }
    if (!generator) {
      generator = await pipeline('text-generation', MODEL_ID, { dtype: 'q4', device: 'wasm', progress_callback });
      activeDevice = 'wasm';
    }
    return generator;
  })().catch(error => { loading = null; generator = null; throw error; });
  return loading;
}
self.addEventListener('message', async event => {
  const data = event.data || {};
  try {
    if (data.type === 'load') {
      await loadModel();
      self.postMessage({ type: 'ready', id: data.id, device: activeDevice });
      return;
    }
    if (data.type === 'chat') {
      const model = await loadModel();
      const output = await model(data.messages || [], { max_new_tokens: 112, do_sample: true, temperature: 0.82, top_p: 0.9, repetition_penalty: 1.12 });
      const generated = output?.[0]?.generated_text;
      const text = Array.isArray(generated) ? generated.at(-1)?.content : generated;
      self.postMessage({ type: 'result', id: data.id, text: String(text || '').trim() });
    }
  } catch (error) {
    self.postMessage({ type: 'error', id: data.id, message: String(error?.message || error).slice(0, 500) });
  }
});
