// unpack.js
export async function unpack(reply) {
  const halves = new Uint8Array(await new Response(reply.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  const count = halves.length / 2;
  const wave = new Int16Array(count);
  let step = 0;
  let value = 0;
  for (let i = 0; i < count; i++) {
    const folded = halves[i] | (halves[count + i] << 8);
    step += (folded >>> 1) ^ -(folded & 1);
    value += step;
    wave[i] = value;
  }
  return wave;
}
