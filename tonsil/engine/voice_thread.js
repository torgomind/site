// voice_thread.js
importScripts("speech.js", "body_engine.js");

onmessage = ({ data }) => {
  try {
    const made = BodyEngine.render(data.voice);
    postMessage({ id: data.id, ...made }, [made.wave.buffer, made.motion.buffer]);
  } catch (problem) {
    postMessage({ id: data.id, error: problem.message });
  }
};
