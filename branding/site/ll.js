// Gemeinsame Helfer für die Seiten des Lehren Lieben. Studios
const LL = {
  // Baut die Adresse der eingebetteten Raum-Ansicht (VDO.Ninja unter /app/).
  raumAdresse({ raum, pw, name, id, extras = [] }) {
    const p = new URLSearchParams();
    p.set("room", raum);
    p.set("password", pw);
    if (name) p.set("label", name);
    if (id) p.set("push", id);
    p.set("ln", "de");
    let adresse = "/app/?" + p.toString();
    for (const schalter of ["webcam", "hideheader", "hidetranslate", "showlabels", "margin", "controlbarspace", "meter=4", ...extras]) {
      adresse += "&" + schalter;
    }
    return adresse;
  },
  betreten(ziel, adresse) {
    const f = document.createElement("iframe");
    f.allow = "camera; microphone; display-capture; autoplay; fullscreen; picture-in-picture; screen-wake-lock";
    f.title = "Raum";
    f.src = adresse;
    ziel.replaceChildren(f);
    document.body.classList.add("raum");
  },
  // Macht aus einem Folgennamen einen sauberen Raumnamen.
  raumname(text) {
    return (text || "").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 30);
  },
};
