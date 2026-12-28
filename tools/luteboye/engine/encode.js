// encode.js
const BLOCK = 44100;
const KBPS = 192;

async function openLame() {
  const reply = await fetch(new URL("./lame.wasm", import.meta.url));
  if (!reply.ok) throw new Error("Missing");
  const { instance } = await WebAssembly.instantiate(await reply.arrayBuffer(), {
    wasi_snapshot_preview1: { proc_exit: (code) => { throw new Error(`Exit ${code}`); } },
    env: { emscripten_notify_memory_growth: () => {} },
  });
  instance.exports._initialize();
  return instance.exports;
}

async function encode({ left, right, rate }) {
  const lame = await openLame();
  const settings = lame.malloc(20);
  new Int32Array(lame.memory.buffer, settings, 5).set([2, rate, KBPS, 0, 0]);
  new Float32Array(lame.memory.buffer, settings, 5)[3] = -1;
  const encoder = lame.enc_init(settings);
  lame.free(settings);
  if (!encoder) throw new Error("No encoder");
  const chunks = [];
  const take = (size) => {
    if (size < 0) throw new Error(`Encoding ${size}`);
    chunks.push(new Uint8Array(lame.memory.buffer, lame.enc_get_out_buf(encoder), size).slice());
  };
  for (let at = 0; at < left.length; at += BLOCK) {
    const count = Math.min(BLOCK, left.length - at);
    const spots = lame.enc_get_pcm(encoder, count);
    const [a, b] = new Int32Array(lame.memory.buffer, spots, 2);
    new Float32Array(lame.memory.buffer, a, count).set(left.subarray(at, at + count));
    new Float32Array(lame.memory.buffer, b, count).set(right.subarray(at, at + count));
    take(lame.enc_encode(encoder, count));
    postMessage({ done: at / left.length });
  }
  take(lame.enc_flush(encoder));
  postMessage({ file: new Blob(chunks, { type: "audio/mpeg" }) });
}

onmessage = ({ data }) => encode(data).catch((error) => postMessage({ error: error.message }));
