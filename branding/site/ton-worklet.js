// Holt den Ton unverändert aus dem Audio-Strom und reicht ihn in Zehntelsekunden-Blöcken weiter.
class LLTon extends AudioWorkletProcessor {
  constructor() {
    super();
    this.laenge = Math.round(sampleRate / 10);
    this.puffer = [];
    this.stand = 0;
  }
  process(eingaenge) {
    const ein = eingaenge[0];
    if (!ein || !ein.length) return true;
    if (this.puffer.length !== ein.length) { this.puffer = ein.map(() => new Float32Array(this.laenge)); this.stand = 0; }
    let gelesen = 0;
    const n = ein[0].length;
    while (gelesen < n) {
      const stueck = Math.min(n - gelesen, this.laenge - this.stand);
      for (let k = 0; k < ein.length; k++) this.puffer[k].set(ein[k].subarray(gelesen, gelesen + stueck), this.stand);
      this.stand += stueck; gelesen += stueck;
      if (this.stand === this.laenge) {
        this.port.postMessage(this.puffer, this.puffer.map((p) => p.buffer));
        this.puffer = ein.map(() => new Float32Array(this.laenge));
        this.stand = 0;
      }
    }
    return true;
  }
}
registerProcessor("ll-ton", LLTon);
