// Aufnahme im Raum: Jede Person nimmt ihre eigene Kamera und ihr eigenes Mikrofon lokal auf
// (unabhängig von der Leitung) und lädt die Teile laufend hoch. Es entstehen zwei Spuren je Person:
//   1. Bild mit Ton als MP4 (H.264, 8 Mbit/s; Ton AAC 320 kbit/s als Referenz zum Ausrichten)
//   2. der Ton allein, verlustfrei als WAV (24 Bit, Abtastrate des Geräts), ohne Filter des Browsers
// Start und Stopp gibt die Leitung für alle vor; der Zustand kommt vom Backend.
LL.Aufnahme = class {
  constructor({ id, pw, team, name, frame, anzeige, knopf, audio }) {
    Object.assign(this, { id, pw, team, name, frame, anzeige, knopf, audio });
    this.rek = null;          // laufender MediaRecorder
    this.take = null;
    this.schlange = [];       // Teile, die noch hochgeladen werden
    this.laedt = false;
    this.naechstes = 0;       // Nummer des nächsten Teils
    this.hochgeladen = 0;
    this.versatz = 0;         // Serverzeit minus eigene Uhr
    this.zustand = null;
    this.erledigteTakes = new Set();
    if (this.team && this.knopf) {
      this.knopf.hidden = false;
      this.knopf.addEventListener("click", () => this.schalte());
    }
    window.addEventListener("beforeunload", (e) => {
      if (this.rek || this.ton || this.schlange.length || this.laedt) { e.preventDefault(); e.returnValue = ""; }
    });
    this.takt();
  }

  kopf(extra = {}) {
    return { "x-ll-pw": this.pw, ...extra };   // die Leitung erkennt der Server am angemeldeten Gerät
  }

  async takt() {
    try {
      const t0 = Date.now();
      const r = await fetch(`/api/s/${this.id}/status`, { headers: this.kopf(), cache: "no-store" });
      if (r.ok) {
        const s = await r.json();
        this.versatz = s.jetzt - (t0 + Date.now()) / 2;
        this.zustand = s.aufnahme;
        const soll = s.aufnahme.laeuft && !this.erledigteTakes.has(s.aufnahme.take);
        if (soll && !this.rek) this.starte(s.aufnahme.take);
        if (!s.aufnahme.laeuft && this.rek) this.stoppe();
      }
    } catch (_) { /* Netz kurz weg: beim nächsten Takt wieder */ }
    this.zeige();
    setTimeout(() => this.takt(), 1500);
  }

  // Eigene Kamera und eigenes Mikrofon aus der Raum-Ansicht holen (erst nach dem Beitreten vorhanden).
  strom() {
    try {
      const w = this.frame.contentWindow;
      const start = w.document.getElementById("gowebcam");
      if (start && start.offsetParent) return null;   // noch im Kamera-Check
      const s = w.session && w.session.streamSrc;
      if (!s) return null;
      const spuren = s.getTracks().filter((t) => t.readyState === "live");
      return spuren.some((t) => t.kind === "audio") ? new MediaStream(spuren) : null;
    } catch (_) { return null; }
  }

  starte(take) {
    const strom = this.strom();
    if (!strom) return;   // noch nicht im Raum, nächster Takt versucht es wieder
    const hatBild = strom.getVideoTracks().length > 0;
    const typen = hatBild
      ? ['video/mp4;codecs="avc1.640028,mp4a.40.2"', 'video/webm;codecs="h264,opus"', 'video/webm;codecs="vp9,opus"', 'video/webm;codecs="vp8,opus"', "video/webm"]
      : ['audio/webm;codecs="opus"', "audio/mp4", "audio/webm"];
    const typ = typen.find((t) => MediaRecorder.isTypeSupported(t));
    let rek;
    try {
      rek = new MediaRecorder(strom, { mimeType: typ, videoBitsPerSecond: 8000000, audioBitsPerSecond: 320000 });
    } catch (_) { return; }
    const bild = strom.getVideoTracks()[0]?.getSettings() || {};
    this.take = take;
    this.spur = (LL.raumname(this.name) || "gast").slice(0, 24) + "-" + Math.random().toString(36).slice(2, 6);
    this.naechstes = 0;
    this.hochgeladen = 0;
    this.meta = { typ: rek.mimeType || typ, breite: bild.width || 0, hoehe: bild.height || 0, start: 0 };
    rek.onstart = () => { this.meta.start = Math.round(Date.now() + this.versatz); };
    const bildKopf = () => ({
      "content-type": this.meta.typ, "x-ll-name": encodeURIComponent(this.name), "x-ll-start": String(this.meta.start),
      "x-ll-breite": String(this.meta.breite), "x-ll-hoehe": String(this.meta.hoehe),
    });
    rek.ondataavailable = (e) => {
      if (e.data && e.data.size) { this.schlange.push({ n: this.naechstes++, daten: e.data, take, spur: this.spur, kopf: bildKopf() }); this.lade(); }
    };
    rek.onerror = (e) => { console.error('Aufnahmefehler', typ, e.error && e.error.name, e.error && e.error.message); };
    rek.onstop = () => {
      this.erledigteTakes.add(take);
      this.schlange.push({ ende: true, teile: this.naechstes, take, spur: this.spur });
      this.rek = null;
      this.lade();
    };
    this.rek = rek;
    rek.start(6000);
    this.starteTon(strom, take);
  }

  // Zweite Spur: der Ton allein, verlustfrei (WAV, 24 Bit). Scheitert das, bleibt die Bildspur mit Ton.
  async starteTon(strom, take) {
    try {
      const ctx = this.audio || (this.audio = new AudioContext());
      await ctx.resume();
      if (!this.tonGeladen) { await ctx.audioWorklet.addModule("/ton-worklet.js"); this.tonGeladen = true; }
      const quelle = ctx.createMediaStreamSource(new MediaStream(strom.getAudioTracks()));
      const knoten = new AudioWorkletNode(ctx, "ll-ton", { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: "max" });
      const spur = this.spur + "-ton";
      const ton = { quelle, knoten, take, spur, nr: 0, stuecke: [], bytes: 0, kanaele: 0, start: 0 };
      const schicke = (letztes) => {
        if (!ton.bytes && !letztes) return;
        if (ton.bytes) {
          this.schlange.push({
            n: ton.nr++, daten: new Blob(ton.stuecke, { type: "audio/wav" }), take, spur,
            kopf: {
              "content-type": "audio/wav", "x-ll-name": encodeURIComponent(this.name), "x-ll-start": String(ton.start),
              "x-ll-rate": String(ctx.sampleRate), "x-ll-kanaele": String(ton.kanaele), "x-ll-bits": "24",
            },
          });
          ton.stuecke = []; ton.bytes = 0;
        }
        if (letztes) this.schlange.push({ ende: true, teile: ton.nr, take, spur });
        this.lade();
      };
      ton.schicke = schicke;
      knoten.port.onmessage = (e) => {
        const kanaele = e.data;
        if (!ton.kanaele) { ton.kanaele = Math.min(kanaele.length, 2); ton.start = Math.round(Date.now() + this.versatz - 100); }
        const n = kanaele[0].length, k = ton.kanaele;
        const aus = new Uint8Array(n * k * 3);
        let o = 0;
        for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) {
          const w = Math.max(-1, Math.min(1, kanaele[c][i]));
          const v = Math.round(w * 8388607);
          aus[o++] = v & 255; aus[o++] = (v >> 8) & 255; aus[o++] = (v >> 16) & 255;
        }
        ton.stuecke.push(aus); ton.bytes += aus.length;
        if (ton.bytes >= ctx.sampleRate * k * 3 * 6) schicke(false);   // etwa alle sechs Sekunden ein Teil
      };
      quelle.connect(knoten);
      if (this.rek) this.ton = ton; else { quelle.disconnect(); }   // Aufnahme wurde inzwischen schon beendet
    } catch (e) { console.error("Tonspur (WAV) nicht möglich:", e && e.message); }
  }

  stoppe() {
    if (this.ton && !this.ton.endet) {
      const ton = this.ton; ton.endet = true;
      try { ton.quelle.disconnect(); } catch (_) {}
      // letzte Blöcke noch abwarten, dann den Rest hochladen und die Spur abschließen
      setTimeout(() => { ton.knoten.port.onmessage = null; ton.schicke(true); this.ton = null; this.zeige(); }, 250);
    }
    if (this.rek && this.rek.state !== "inactive") this.rek.stop();
  }

  async lade() {
    if (this.laedt) return;
    this.laedt = true;
    let pause = 1000;
    while (this.schlange.length) {
      const teil = this.schlange[0];
      const q = `take=${teil.take}&spur=${teil.spur}`;
      try {
        const r = teil.ende
          ? await fetch(`/api/s/${this.id}/fertig?${q}`, { method: "POST", headers: this.kopf({ "content-type": "application/json" }), body: JSON.stringify({ teile: teil.teile }) })
          : await fetch(`/api/s/${this.id}/teil?${q}&n=${teil.n}`, {
              method: "PUT", body: teil.daten, headers: this.kopf(teil.kopf),
            });
        if (!r.ok && r.status < 500) throw new Error("abgelehnt " + r.status);
        if (!r.ok) throw new Error("Server " + r.status);
        this.schlange.shift();
        if (!teil.ende) this.hochgeladen += teil.daten.size;
        pause = 1000;
      } catch (e) {
        if (String(e.message).startsWith("abgelehnt")) { this.schlange.shift(); this.fehler = true; }
        else { await new Promise((ok) => setTimeout(ok, pause)); pause = Math.min(pause * 2, 15000); }
      }
      this.zeige();
    }
    this.laedt = false;
    this.zeige();
  }

  async schalte() {
    this.knopf.disabled = true;
    const aktion = this.zustand?.laeuft ? "stop" : "start";
    try {
      const r = await fetch(`/api/s/${this.id}/aufnahme`, { method: "POST", headers: this.kopf({ "content-type": "application/json" }), body: JSON.stringify({ aktion }) });
      if (r.ok) this.zustand = (await r.json()).aufnahme;
    } catch (_) {}
    this.knopf.disabled = false;
    this.zeige();
  }

  zeige() {
    const laeuft = !!this.zustand?.laeuft;
    const offen = this.schlange.length > 0 || this.laedt || ((!!this.rek || !!this.ton) && !laeuft);
    const mb = (this.hochgeladen / 1048576).toFixed(0);
    let text = "";
    let art = "";
    if (laeuft && this.rek) {
      const sek = Math.max(0, Math.floor((Date.now() + this.versatz - this.zustand.start) / 1000));
      const zeit = `${String(Math.floor(sek / 60)).padStart(2, "0")}:${String(sek % 60).padStart(2, "0")}`;
      text = `Aufnahme läuft · ${zeit}`; art = "laeuft";
    } else if (laeuft) {
      text = "Aufnahme läuft, deine Spur startet nach dem Beitreten"; art = "wartet";
    } else if (offen) {
      text = `Wird hochgeladen, bitte Fenster offen lassen · ${mb} MB`; art = "laedt";
    } else if (this.take) {
      text = this.fehler ? "Upload unvollständig, bitte sag uns Bescheid" : `Aufnahme hochgeladen · ${mb} MB`; art = "fertig";
    }
    this.anzeige.textContent = text;
    this.anzeige.dataset.art = art;
    if (this.knopf) {
      this.knopf.textContent = laeuft ? "Aufnahme beenden" : "Aufnahme starten";
      this.knopf.classList.toggle("stopp", laeuft);
    }
  }
};
