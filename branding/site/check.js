// Technik-Check für Gäste: Kamera, Mikrofon mit Probeaufnahme, Kopfhörer.
// Alles bleibt im Browser. Es wird nichts hochgeladen oder gespeichert.
(() => {
  const $ = (id) => document.getElementById(id);
  const schritte = [...document.querySelectorAll("[data-schritt]")];
  let aktuell = 1;
  let strom = null;        // Kamera + Mikrofon
  let audioKontext = null;
  let pegelLauf = 0;
  const erledigt = { kamera: false, mikro: false, probe: false, ton: false };

  function zeige(n) {
    aktuell = n;
    schritte.forEach((s) => (s.hidden = +s.dataset.schritt !== n));
    $("fortschritt").textContent = `Schritt ${n} von 5`;
    $("balken").style.width = n * 20 + "%";
    window.scrollTo(0, 0);
    schritte[n - 1].querySelector("h1").focus?.();
    if (n === 3) starteMessung(); else stoppeMessung();
    if (n === 5) abschluss();
  }

  // ── Schritt 1: Browser prüfen, Zugriff holen ──
  const ua = navigator.userAgent;
  const mobil = /Android|iPhone|iPad/i.test(ua);
  const chromium = /Chrome\//.test(ua) && !/OPR\//.test(ua);
  if (mobil) {
    $("browserhinweis").textContent = "Du bist gerade am Handy oder Tablet. Für die Aufnahme brauchen wir einen Computer. Mach den Check am besten dort.";
    $("browserhinweis").classList.add("warn"); $("browserhinweis").hidden = false;
  } else if (!chromium) {
    $("browserhinweis").textContent = "Am zuverlässigsten läuft das Studio in Chrome oder Edge. Wenn du einen der beiden hast, öffne diese Seite bitte dort.";
    $("browserhinweis").classList.add("warn"); $("browserhinweis").hidden = false;
  }

  async function holeStrom(kameraId, mikroId) {
    if (strom) strom.getTracks().forEach((t) => t.stop());
    strom = await navigator.mediaDevices.getUserMedia({
      video: kameraId ? { deviceId: { exact: kameraId } } : { width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: mikroId ? { deviceId: { exact: mikroId } } : true,
    });
    $("bild").srcObject = strom;
    return strom;
  }

  async function fuelleGeraete() {
    const geraete = await navigator.mediaDevices.enumerateDevices();
    const fuelle = (feld, art, aktiv) => {
      feld.replaceChildren();
      geraete.filter((g) => g.kind === art).forEach((g, i) => {
        const o = new Option(g.label || `Gerät ${i + 1}`, g.deviceId);
        if (g.deviceId === aktiv) o.selected = true;
        feld.add(o);
      });
    };
    fuelle($("kamera"), "videoinput", strom?.getVideoTracks()[0]?.getSettings().deviceId);
    fuelle($("mikro"), "audioinput", strom?.getAudioTracks()[0]?.getSettings().deviceId);
    fuelle($("ausgabe"), "audiooutput", "default");
    const waehlbar = "setSinkId" in HTMLMediaElement.prototype && $("ausgabe").options.length > 1;
    $("ausgabe").hidden = $("ausgabefeld").hidden = !waehlbar;
  }

  $("start").addEventListener("click", async () => {
    $("fehler").hidden = true;
    $("start").disabled = true;
    try {
      await holeStrom();
      await fuelleGeraete();
      zeige(2);
    } catch (e) {
      const verweigert = e.name === "NotAllowedError" || e.name === "SecurityError";
      $("fehler").textContent = verweigert
        ? "Dein Browser hat den Zugriff nicht erlaubt. Klick links neben der Adresszeile auf das Schloss oder das Kamera-Symbol, erlaube Kamera und Mikrofon und lade die Seite neu."
        : "Wir finden keine Kamera oder kein Mikrofon. Ist beides angeschlossen und nicht von einem anderen Programm belegt, zum Beispiel Zoom oder Teams?";
      $("fehler").hidden = false;
    }
    $("start").disabled = false;
  });

  $("kamera").addEventListener("change", () => holeStrom($("kamera").value, $("mikro").value));
  $("mikro").addEventListener("change", async () => { await holeStrom($("kamera").value, $("mikro").value); starteMessung(); });

  // ── Schritt 3: Pegel und Probeaufnahme ──
  function starteMessung() {
    stoppeMessung();
    if (!strom) return;
    audioKontext = audioKontext || new AudioContext();
    audioKontext.resume();
    const quelle = audioKontext.createMediaStreamSource(strom);
    const analyse = audioKontext.createAnalyser();
    analyse.fftSize = 1024;
    quelle.connect(analyse);
    const daten = new Float32Array(analyse.fftSize);
    const tick = () => {
      analyse.getFloatTimeDomainData(daten);
      let summe = 0;
      for (const w of daten) summe += w * w;
      const laut = Math.min(1, Math.sqrt(summe / daten.length) * 6);
      $("pegel").style.width = Math.round(laut * 100) + "%";
      if (laut > 0.15) erledigt.mikro = true;
      pegelLauf = requestAnimationFrame(tick);
    };
    tick();
  }
  function stoppeMessung() { cancelAnimationFrame(pegelLauf); }

  $("aufnehmen").addEventListener("click", () => {
    if (!strom) return;
    const knopf = $("aufnehmen");
    const ton = new MediaStream(strom.getAudioTracks());
    const rekorder = new MediaRecorder(ton);
    const teile = [];
    rekorder.ondataavailable = (e) => teile.push(e.data);
    rekorder.onstop = () => {
      const probe = $("probe");
      if (probe.src) URL.revokeObjectURL(probe.src);
      probe.src = URL.createObjectURL(new Blob(teile, { type: rekorder.mimeType }));
      probe.hidden = false;
      $("probehinweis").hidden = false;
      knopf.disabled = false;
      knopf.textContent = "Noch einmal aufnehmen";
      erledigt.probe = true;
      probe.play().catch(() => {});
    };
    knopf.disabled = true;
    let rest = 5;
    knopf.textContent = `Aufnahme läuft, noch ${rest} Sekunden`;
    const uhr = setInterval(() => {
      rest -= 1;
      if (rest <= 0) { clearInterval(uhr); rekorder.stop(); }
      else knopf.textContent = `Aufnahme läuft, noch ${rest} Sekunde${rest === 1 ? "" : "n"}`;
    }, 1000);
    rekorder.start();
  });

  // ── Schritt 4: Testton ──
  $("ton").addEventListener("click", async () => {
    audioKontext = audioKontext || new AudioContext();
    await audioKontext.resume();
    // Drei ruhige Töne nacheinander, als Aufnahme gerendert, damit die Ausgabe wählbar ist.
    const dauer = 2.4, rate = audioKontext.sampleRate;
    const puffer = audioKontext.createBuffer(1, dauer * rate, rate);
    const d = puffer.getChannelData(0);
    [392, 494, 587].forEach((hz, i) => {
      const von = Math.floor(i * 0.7 * rate), laenge = Math.floor(0.9 * rate);
      for (let n = 0; n < laenge && von + n < d.length; n++) {
        const t = n / rate;
        d[von + n] += Math.sin(2 * Math.PI * hz * t) * 0.22 * Math.min(1, t * 30) * Math.exp(-3 * t);
      }
    });
    const ziel = audioKontext.createMediaStreamDestination();
    const spieler = audioKontext.createBufferSource();
    spieler.buffer = puffer;
    spieler.connect(ziel);
    const klang = new Audio();
    klang.srcObject = ziel.stream;
    if (!$("ausgabe").hidden && klang.setSinkId) await klang.setSinkId($("ausgabe").value).catch(() => {});
    await klang.play().catch(() => {});
    spieler.start();
    spieler.onended = () => { klang.pause(); klang.srcObject = null; };
    $("tonhinweis").hidden = false;
    erledigt.ton = true;
  });

  // ── Schritt 5: Zusammenfassung ──
  function abschluss() {
    const name = (feld) => feld.selectedOptions[0]?.textContent || "";
    const zeile = (ok, titel, detail) => {
      const li = document.createElement("li");
      if (!ok) li.className = "offen";
      const marke = document.createElement("span"); marke.textContent = ok ? "✓" : "–";
      const text = document.createElement("span"); text.textContent = titel;
      const klein = document.createElement("small"); klein.textContent = detail;
      text.append(klein); li.append(marke, text);
      return li;
    };
    $("ergebnis").replaceChildren(
      zeile(true, "Kamera", name($("kamera"))),
      zeile(erledigt.mikro || erledigt.probe, "Mikrofon", erledigt.probe ? name($("mikro")) : "Probeaufnahme übersprungen, " + name($("mikro"))),
      zeile(erledigt.ton, "Kopfhörer", erledigt.ton ? "Testton gehört" : "Testton übersprungen"),
    );
    if (strom) { strom.getTracks().forEach((t) => t.stop()); strom = null; }
    // Kommt der Gast über seinen Einladungslink, geht es von hier direkt ins Studio.
    const folge = LL.raumname(new URLSearchParams(location.search).get("f"));
    const pw = new URLSearchParams(location.hash.slice(1)).get("k");
    if (folge && pw) {
      $("insstudio").href = `/gast?f=${encodeURIComponent(folge)}#k=${encodeURIComponent(pw)}`;
      $("insstudio").hidden = false;
    }
  }

  document.querySelectorAll("[data-weiter]").forEach((k) => k.addEventListener("click", () => {
    if (aktuell === 2) erledigt.kamera = true;
    zeige(aktuell + 1);
  }));
  document.querySelectorAll("[data-zurueck]").forEach((k) => k.addEventListener("click", () => zeige(aktuell - 1)));
  $("nochmal").addEventListener("click", () => location.reload());
  schritte.forEach((s) => s.querySelector("h1").setAttribute("tabindex", "-1"));
})();
