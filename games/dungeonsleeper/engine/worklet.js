// worklet.js
import { Mixer } from "./mixer.js";

class Ambience extends AudioWorkletProcessor {
  constructor() {
    super();
    this.mixer = new Mixer(sampleRate);
    this.port.onmessage = ({ data }) => (data.touch ? this.mixer.touch.hear(data.touch) : this.mixer.set(data));
  }
  process(_, [out]) {
    this.mixer.run(out[0], out[1]);
    return true;
  }
}

registerProcessor("ambience", Ambience);
