/* Wiki-Führung: Themenübersicht, Suche und ein Kapitel pro Ansicht. Ohne JavaScript bleibt die ganze Seite lesbar. */
(function () {
  "use strict";
  const art = document.querySelector(".wiki-article");
  if (!art) return;
  const secs = Array.from(art.querySelectorAll(":scope > .wiki-section[id], :scope .wiki-section[id]"));
  if (secs.length < 2) return;
  const fold = (s) => String(s || "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");
  const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const titelBasis = document.title;

  const kap = secs.map((el) => {
    const h = el.querySelector("h2"), k = el.querySelector(".kurz");
    const titel = h ? h.textContent.trim() : el.id;
    return { el, id: el.id, titel, kurz: el.dataset.kurz || (k ? k.textContent.trim() : ""), gruppe: el.dataset.gruppe || "Alle Themen", text: el.textContent.replace(/\s+/g, " ").trim() };
  });
  const gruppen = [];
  kap.forEach((k) => { let g = gruppen.find((x) => x.name === k.gruppe); if (!g) gruppen.push(g = { name: k.gruppe, kap: [] }); g.kap.push(k); });

  document.body.classList.add("wh-on");
  const andere = Array.from(art.children).filter((c) => !secs.includes(c));

  const hub = document.createElement("div");
  hub.className = "wh-hub";
  hub.innerHTML = `<label class="wh-suche"><span>Im Wiki suchen</span><input type="search" id="whSuche" placeholder="Wonach suchst du?" autocomplete="off"></label>
    <div id="whTreffer" class="wh-treffer" aria-live="polite" hidden></div>
    <div id="whThemen">${gruppen.map((g) => `<section class="wh-gruppe"><h2>${esc(g.name)}</h2><div class="wh-kacheln">${g.kap.map((k) => `<a class="wh-kachel" href="#${esc(k.id)}"><b>${esc(k.titel)}</b>${k.kurz ? `<span>${esc(k.kurz)}</span>` : ""}</a>`).join("")}</div></section>`).join("")}</div>`;
  art.insertBefore(hub, art.firstChild);

  const oben = document.createElement("nav");
  oben.className = "wh-oben"; oben.setAttribute("aria-label", "Kapitelführung");
  oben.innerHTML = `<a href="#themen">← Alle Themen</a><span id="whPfad"></span>`;
  art.insertBefore(oben, hub);

  const unten = document.createElement("nav");
  unten.className = "wh-unten"; unten.setAttribute("aria-label", "Vor und zurück");
  art.appendChild(unten);

  const seite = document.querySelector(".wiki-sidebar nav");
  if (seite) seite.innerHTML = `<a class="wh-alle" href="#themen">Alle Themen</a>` + gruppen.map((g) => `<p class="wh-sg">${esc(g.name)}</p>` + g.kap.map((k) => `<a href="#${esc(k.id)}" data-kap="${esc(k.id)}">${esc(k.titel)}</a>`).join("")).join("");

  function zeige(k, innen) {
    secs.forEach((s) => { s.hidden = s !== k.el; });
    andere.forEach((c) => { c.hidden = true; });
    hub.hidden = true; oben.hidden = false; unten.hidden = false;
    document.body.classList.add("wh-kapitel");
    document.getElementById("whPfad").textContent = k.gruppe;
    const i = kap.indexOf(k), vor = kap[i - 1], nach = kap[i + 1];
    unten.innerHTML = (vor ? `<a class="wh-vor" href="#${esc(vor.id)}"><small>Zurück</small>${esc(vor.titel)}</a>` : "<span></span>") + (nach ? `<a class="wh-nach" href="#${esc(nach.id)}"><small>Weiter</small>${esc(nach.titel)}</a>` : "<span></span>");
    document.title = k.titel + " – " + titelBasis;
    markiere(k.id);
    if (innen) {
      for (let p = innen.parentElement; p && p !== k.el; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true;
      innen.scrollIntoView();
    } else {
      art.scrollIntoView();
    }
  }
  function zeigeHub(scrollen) {
    secs.forEach((s) => { s.hidden = true; });
    andere.forEach((c) => { c.hidden = false; });
    hub.hidden = false; oben.hidden = true; unten.hidden = true;
    document.body.classList.remove("wh-kapitel");
    document.title = titelBasis;
    markiere(null);
    if (scrollen) art.scrollIntoView();
  }
  function markiere(id) {
    if (!seite) return;
    seite.querySelectorAll("a").forEach((a) => {
      const an = id ? a.dataset.kap === id : a.classList.contains("wh-alle");
      a.classList.toggle("wh-cur", an);
      if (an) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  }
  function route(scrollen) {
    let id = ""; try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = ""; }
    if (!id || id === "themen") return zeigeHub(scrollen);
    const ziel = document.getElementById(id), sec = ziel && ziel.closest(".wiki-section"), k = sec && kap.find((x) => x.el === sec);
    if (!k) return zeigeHub(scrollen);
    zeige(k, ziel === sec ? null : ziel);
  }
  window.addEventListener("hashchange", () => route(true));

  const feld = document.getElementById("whSuche"), treffer = document.getElementById("whTreffer"), themen = document.getElementById("whThemen");
  feld.addEventListener("input", () => {
    const q = fold(feld.value).trim(), teile = q.split(/\s+/).filter(Boolean);
    if (!teile.length) { treffer.hidden = true; themen.hidden = false; return; }
    const liste = kap.filter((k) => { const t = fold(k.titel + " " + k.kurz + " " + k.text); return teile.every((x) => t.includes(x)); })
      .sort((a, b) => Number(teile.every((x) => fold(b.titel).includes(x))) - Number(teile.every((x) => fold(a.titel).includes(x))));
    themen.hidden = true; treffer.hidden = false;
    treffer.innerHTML = liste.length
      ? `<p class="wh-anzahl">${liste.length} ${liste.length === 1 ? "Kapitel" : "Kapitel"} gefunden</p><div class="wh-kacheln">${liste.map((k) => `<a class="wh-kachel" href="#${esc(k.id)}"><b>${esc(k.titel)}</b><span>${esc(k.kurz || k.gruppe)}</span></a>`).join("")}</div>`
      : `<p class="wh-anzahl">Dazu haben wir nichts gefunden. Versuch es mit einem anderen Wort.</p>`;
  });
  route(false);
})();
