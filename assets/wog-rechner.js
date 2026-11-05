/* Edelstein-Rechner für World of Gems. Die Eingaben bleiben im Browser, es wird nichts gespeichert oder gesendet.
   WogCalc enthält nur die Rechnung, damit sie sich gegen die Spielformeln prüfen lässt. */
(function (root) {
  "use strict";
  const D = root.WOG_DATA;

  /* ---------- Rechnung ---------- */
  const STUFEN = ["roh", "cut", "zert", "silber", "gold", "platin"];
  const STUFEN_NAME = { roh: "Rohstein", cut: "Geschliffen", zert: "Zertifiziert", silber: "Silberschmuck", gold: "Goldschmuck", platin: "Platinschmuck" };
  const istSchmuck = (st) => !!D.metals[st];

  function preis(g, st) {
    if (!istSchmuck(st)) return g[st];
    const m = D.metals[st];
    return Math.round((g.zert + m.bars * m.barren) * D.eco.margin * (st === "platin" ? D.eco.prestige : 1));
  }
  function satFaktor(s) { const e = D.eco; return Math.max(e.satFloor, 1 - e.satSlope * Math.max(0, s - e.satFree)); }
  function satFlaeche(s) {
    const e = D.eco, F = e.satFree, k = e.satSlope, fl = e.satFloor;
    if (s <= F) return s;
    const s2 = F + (1 - fl) / k, x = Math.min(s, s2) - F;
    return F + x - k * x * x / 2 + (s > s2 ? fl * (s - s2) : 0);
  }
  function satSchnitt(a, b) { return b - a > 1e-9 ? (satFlaeche(b) - satFlaeche(a)) / (b - a) : satFaktor(a); }

  const heute = () => new Date().toISOString().slice(0, 10);
  function freigegeben(g, tag) { return !g.ab || (tag || heute()) >= g.ab; }
  function tagePlus(iso, n) { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function fundwoche(g, tag) { tag = tag || heute(); return !!g.ab && tag >= g.ab && tag < tagePlus(g.ab, D.dep.fund_days); }
  function neuerStein(rar, tag) { return D.gems.find((g) => g.neu && !g.noMine && g.rarity === rar && freigegeben(g, tag)) || null; }
  function rarAnteil(rar) { let vor = 0; for (const t of D.rarityCdf) { if (t.rarity === rar) return t.p - vor; vor = t.p; } return 0; }
  /* Anteil an allen Vorkommen: Seltenheit × Anteil innerhalb der Seltenheit */
  function vorkommenAnteil(g, tag) {
    if (g.noMine || !freigegeben(g, tag)) return 0;
    const n = D.oldCount[g.rarity] || 1, neu = neuerStein(g.rarity, tag);
    let s = 0;
    if (neu) {
      const basis = 1 / (n + 1), sn = fundwoche(neu, tag) ? Math.min(D.dep.max_share, basis * D.dep.share_mult) : basis;
      s = g.id === neu.id ? sn : (1 - sn) / n;
    } else s = 1 / n;
    return rarAnteil(g.rarity) * s;
  }

  function markgruppe(st) { return istSchmuck(st) ? "schmuck" : st === "zert" ? "zertifiziert" : st; }
  /* Tagesmenge des Markts in Stück (bei mittlerer Nachfrage) */
  function marktMenge(g, st, spieler, tag) {
    const gr = markgruppe(st), wert = D.capValue[gr] || 1200, skala = D.capScale[gr] || 0.5;
    let m = 1;
    if (g.rarity !== "mystisch") {
      const alt = D.oldCount[g.rarity] || 0, neu = D.gems.filter((x) => x.neu && !x.noMine && x.rarity === g.rarity && freigegeben(x, tag)).length;
      if (alt > 0 && neu > 0) m *= alt / (alt + neu);
    }
    if (g.neu && fundwoche(g, tag)) m *= D.fundCapMult;
    return Math.max(1, wert * Math.max(4, spieler) * m * skala / Math.max(1, preis(g, st)));
  }
  /* So viele Stück gehen auf einmal zum vollen Kurs weg */
  function vollpreisMenge(g, st, sat, spieler, tag) { return Math.max(0, (D.eco.satFree - sat) * marktMenge(g, st, spieler, tag) / D.eco.ownWeight); }
  function erholungH(g, st) { return Math.max(0.25, Math.min(48, D.halfLife * (D.stageHalfLife[markgruppe(st)] || 1) * (D.rarityHalfLife[g.rarity] || 1))); }

  function plaetze(level) { return 1 + D.slotLevels.filter((L) => level >= L).length; }
  function fabrik(id, level, g, bonus) {
    const f = D.factory[id], sek = f.sec / (1 + f.speed * level) * (1 - (bonus || 0)) * (D.timeMult[g.rarity] || 1);
    return { sek, plaetze: plaetze(level), proStunde: 3600 / sek * plaetze(level) };
  }
  function zustandFaktor(c) { c = Math.max(0, Math.min(100, c)); return c >= 50 ? 0.5 + 0.5 * c / 100 : 0.75 * c / 50; }
  /* Mittlerer Förderfaktor, wenn die Mine alle x Stunden wieder auf 100 % gewartet wird */
  function wartungFaktor(x) {
    const n = 200, unten = 100 - D.maint.decay * x; let s = 0;
    for (let i = 0; i < n; i++) s += zustandFaktor(100 - (100 - unten) * (i + 0.5) / n);
    return s / n;
  }
  function bauKosten(rar, minen) { return Math.round(D.mine.base * D.mine.cost[rar] * Math.pow(D.mine.growth, minen)); }
  function techKosten(rar, T) { return Math.round(D.mine.tech.base * D.mine.tech.cost[rar] * Math.pow(D.mine.tech.growth, T)); }
  function techKits(rar, T) { return Math.round(D.mine.tech.kit[rar] * Math.pow(D.mine.tech.kitGrowth, T)); }
  function techName(T) { let n = ""; for (const t of D.mine.tech.tiers) if (T >= t[0]) n = t[1]; return n; }

  /* Eine Mine von der Eröffnung bis zum Ende */
  function mine(g, p, T) {
    if (g.noMine) return null;
    const rar = g.rarity; if (T == null) T = p.tech[rar];
    const techF = 1 + D.mine.tech.bonus * T, cf = wartungFaktor(p.wartungH);
    const proStunde = D.mine.rate[rar] * 60 * techF * cf, menge = D.mine.cap[rar] * p.reich;
    const stunden = Math.min(D.mine.leaseDays * 24, menge / proStunde), foerder = proStunde * stunden, leer = menge / proStunde <= D.mine.leaseDays * 24;
    const bau = bauKosten(rar, p.minen);
    const unterhalt = D.upkeep[rar] * (1 + D.mine.tech.upkeep * T) * (1 - p.unterhaltBonus) * stunden;
    let wartung = 0, wartungen = 0;
    if (p.fernwartung) {
      const voll = D.maint.base * D.maint.rar[rar] * techF, verlust = Math.min(100, D.maint.decay * p.wartungH);
      wartungen = Math.floor(stunden / p.wartungH);
      wartung = wartungen * Math.max(1, Math.ceil(voll * (D.maint.fixed + (1 - D.maint.fixed) * verlust / 100)));
    }
    const gesamt = bau + unterhalt + wartung, jeStein = gesamt / foerder;
    const rohwert = foerder * preis(g, "roh") * p.kurs * satFaktor(p.sat);
    const gewinn = rohwert - gesamt, gewinnTag = gewinn / (stunden / 24);
    return { proStunde, menge, stunden, foerder, leer, bau, unterhalt, wartung, wartungen, gesamt, jeStein, rohwert, gewinn, gewinnTag };
  }

  /* Veredelung: Erlös je Rohstein bei Verkauf in jeder Stufe */
  function kette(g, p) {
    const sf = satFaktor(p.sat), cp = D.costPct, verkauf = (st) => preis(g, st) * p.kurs * sf, kosten = (st) => preis(g, st) * p.kurs * cp;
    const sch = fabrik("schleiferei", p.lvl.schleiferei, g, p.fabrikBonus), lab = fabrik("zertlabor", p.lvl.zertlabor, g, p.fabrikBonus), wer = fabrik("schmuckwerkstatt", p.lvl.schmuckwerkstatt, g, p.fabrikBonus);
    const k1 = kosten("cut"), k2 = kosten("zert"), mineKosten = g.noMine ? 0 : mine(g, p).jeStein;
    const zeile = (st, netto, davor, f, kostenSchritt, name) => {
      const mehr = davor == null ? null : netto - davor;
      return { st, name: STUFEN_NAME[st], preis: preis(g, st), aktuell: verkauf(st), erloes: netto, gewinn: netto - mineKosten, mehr, kostenSchritt, fab: f, fabName: name, proStunde: f ? mehr * f.proStunde : null };
    };
    const zeilen = [zeile("roh", verkauf("roh"), null, null, 0, "")];
    const nCut = verkauf("cut") - k1; zeilen.push(zeile("cut", nCut, verkauf("roh"), sch, k1, D.factory.schleiferei.name));
    const nZert = verkauf("zert") - k1 - k2; zeilen.push(zeile("zert", nZert, nCut, lab, k2, D.factory.zertlabor.name));
    for (const m of Object.keys(D.metals)) {
      const k3 = kosten(m), bar = D.metals[m].bars * D.metals[m].barren;
      zeilen.push(zeile(m, verkauf(m) - k1 - k2 - k3 - bar, nZert, wer, k3 + bar, D.factory.schmuckwerkstatt.name));
    }
    return { zeilen, mineKosten };
  }
  function schmuckZeile(z, wahl) {
    const s = z.filter((r) => istSchmuck(r.st));
    if (wahl !== "best") return s.find((r) => r.st === wahl);
    return s.reduce((a, b) => (b.proStunde > a.proStunde ? b : a));
  }
  function besteStufe(z, wahl) {
    const erlaubt = z.filter((r) => !istSchmuck(r.st) || wahl === "best" || r.st === wahl);
    return erlaubt.reduce((a, b) => (b.erloes > a.erloes ? b : a));
  }
  function techNutzen(g, p) {
    if (g.noMine) return null;
    const T = p.tech[g.rarity], a = mine(g, p, T), b = mine(g, p, T + 1), plus = b.gewinnTag - a.gewinnTag;
    const kosten = techKosten(g.rarity, T), n = Math.max(1, p.minenSeltenheit);
    return { T, neu: T + 1, kosten, kits: techKits(g.rarity, T), plus, tage: plus > 0 ? kosten / (plus * n) : null, name: techName(T), nameNeu: techName(T + 1) };
  }
  root.WogCalc = { preis, satFaktor, satSchnitt, vorkommenAnteil, marktMenge, vollpreisMenge, erholungH, plaetze, fabrik, zustandFaktor, wartungFaktor, bauKosten, techKosten, techKits, mine, kette, schmuckZeile, besteStufe, techNutzen, freigegeben, fundwoche, neuerStein, istSchmuck, STUFEN, STUFEN_NAME };

  /* ---------- Oberfläche ---------- */
  if (typeof document === "undefined") return;
  const $ = (id) => document.getElementById(id);
  if (!$("wrVergleich")) return;

  const fmt = (n, d) => (n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("de-DE", { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d || 0 }));
  const eur = (n, d) => (n == null || !isFinite(n) ? "–" : fmt(n, d) + " €");
  const eurK = (n) => eur(n, Math.abs(n) < 100 ? 1 : 0);
  const pct = (x) => fmt(x * 100, x * 100 < 10 ? 2 : 1) + " %";
  const datum = (iso) => iso ? iso.split("-").reverse().join(".") : "";
  const dauer = (sek) => sek < 90 ? fmt(sek, 0) + " s" : sek < 5400 ? fmt(sek / 60, 1) + " min" : fmt(sek / 3600, 1) + " h";
  const stunden = (h) => h < 48 ? fmt(h, 1) + " h" : fmt(h / 24, 1) + " Tage";
  const num = (id, min, max) => { const v = Number($(id).value); return isFinite(v) ? Math.max(min, Math.min(max, v)) : min; };
  const NETZ = (n) => (n < 0 ? "minus" : "plus");

  const RAR = ["common", "uncommon", "rare", "epic", "legendary"];
  let auswahl = "rosenquarz";
  function werte() {
    const tech = {}; RAR.forEach((r) => { tech[r] = num("wrT_" + r, 0, 15); });
    return { minen: num("wrMinen", 0, 50), minenSeltenheit: num("wrMinenRar", 1, 50), tech,
      lvl: { schleiferei: num("wrL_schleiferei", 0, 15), zertlabor: num("wrL_zertlabor", 0, 15), schmuckwerkstatt: num("wrL_schmuckwerkstatt", 0, 15) },
      fabrikBonus: num("wrFabrikBonus", 0, 60) / 100, unterhaltBonus: num("wrUnterhaltBonus", 0, 60) / 100,
      wartungH: Number($("wrWartung").value), fernwartung: $("wrWartungArt").value === "fern", reich: Number($("wrReich").value),
      kurs: num("wrKurs", 45, 195) / 100, sat: num("wrSat", 0, 500) / 100, spieler: num("wrSpieler", 4, 5000), metall: $("wrMetall").value };
  }
  function zeilen(p) {
    const kommend = $("wrKommend").checked;
    return D.gems.filter((g) => kommend || WogCalc.freigegeben(g)).map((g) => {
      const m = mine(g, p), k = kette(g, p), sch = schmuckZeile(k.zeilen, p.metall), best = besteStufe(k.zeilen, p.metall);
      return { g, m, k, sch, best, anteil: vorkommenAnteil(g), voll: vollpreisMenge(g, sch.st, p.sat, p.spieler) };
    });
  }
  const SORT = { name: (r) => r.g.name, anteil: (r) => -r.anteil, mine: (r) => -(r.m ? r.m.gewinnTag : -Infinity), stein: (r) => -r.best.gewinn, werk: (r) => -r.sch.proStunde, wert: (r) => -preis(r.g, r.best.st) };
  function sortiere(l) { const key = $("wrSort").value, f = SORT[key]; return l.slice().sort((a, b) => { const x = f(a), y = f(b); return key === "name" ? String(x).localeCompare(String(y), "de") : x - y; }); }

  function tag(g) {
    if (!WogCalc.freigegeben(g)) return `<span class="wr-tag">ab ${datum(g.ab)}</span>`;
    if (g.neu && WogCalc.fundwoche(g)) return `<span class="wr-tag">Fundwoche</span>`;
    return "";
  }
  function renderVergleich(p) {
    const rows = sortiere(zeilen(p));
    $("wrVergleich").innerHTML = rows.map((r) => {
      const g = r.g, an = g.id === auswahl;
      return `<tr class="${an ? "wr-an" : ""}"><th scope="row"><button type="button" class="wr-stein" data-id="${g.id}" aria-pressed="${an}"><i style="background:${g.color}"></i><span>${g.name}${tag(g)}<small>${D.rarityNames[g.rarity]}</small></span></button></th>
        <td>${g.noMine ? "keine Mine" : pct(r.anteil)}</td>
        <td>${r.m ? fmt(r.m.proStunde, r.m.proStunde < 100 ? 1 : 0) : "–"}</td>
        <td>${r.m ? eur(r.m.jeStein, 2) : "–"}</td>
        <td class="${r.m && r.m.gewinnTag < 0 ? "wr-neg" : ""}">${r.m ? eurK(r.m.gewinnTag) : "–"}</td>
        <td>${r.best.name}<small>${eurK(r.best.gewinn)} je Stein</small></td>
        <td class="${r.sch.proStunde < 0 ? "wr-neg" : ""}">${eurK(r.sch.proStunde)}<small>${r.sch.name}</small></td>
        <td>${fmt(r.voll)} Stück</td></tr>`;
    }).join("");
  }
  function kv(a, b, hint) { return `<div><dt>${a}${hint ? `<small>${hint}</small>` : ""}</dt><dd>${b}</dd></div>`; }
  function renderDetail(p) {
    const g = D.gems.find((x) => x.id === auswahl) || D.gems[0], rar = g.rarity, m = mine(g, p), k = kette(g, p), tn = techNutzen(g, p), a = vorkommenAnteil(g);
    $("wrDetailName").innerHTML = `<i style="background:${g.color}"></i>${g.name}<small>${D.rarityNames[rar]}${!WogCalc.freigegeben(g) ? " · erst ab " + datum(g.ab) : ""}</small>`;
    /* Vorkommen */
    let hinweis = "";
    if (g.meteor) hinweis = "Peridot liegt nie auf der Karte. Du bekommst ihn nur aus der Analyse von Pallasit-Meteoriten in der Sternenwarte.";
    else if (g.noMine) hinweis = "Für diesen Stein gibt es keine Mine. Er kommt über den Meisterpfad und später das Kieswerk.";
    else if (WogCalc.fundwoche(g)) hinweis = "Gerade ist Fundwoche: Der Stein liegt doppelt so oft auf der Karte, und der Markt nimmt mehr davon ab.";
    else if (g.neu && !WogCalc.freigegeben(g)) hinweis = `Der Stein kommt am ${datum(g.ab)} ins Spiel. In den ersten ${D.dep.fund_days} Tagen liegt er doppelt so oft auf der Karte.`;
    $("wrVorkommen").innerHTML = (g.noMine ? "" : `<dl class="wr-kv">
      ${kv("Anteil an allen Vorkommen", pct(a), "Von 1.000 Vorkommen sind etwa " + fmt(a * 1000) + " " + g.name)}
      ${kv("Seltenheit gesamt", pct(rarAnteil(rar)), D.rarityNames[rar] + " insgesamt")}
      ${kv("Menge je Vorkommen", fmt(D.mine.cap[rar] * (1 - D.mine.jitter)) + " bis " + fmt(D.mine.cap[rar] * (1 + D.mine.jitter)) + " Stück", "Normal: " + fmt(D.mine.cap[rar]))}
    </dl>`) + (hinweis ? `<p class="wr-hinweis">${hinweis}</p>` : "");
    /* Fördertechnik */
    $("wrFoerder").innerHTML = !m ? `<p class="wr-hinweis">Dieser Stein wird nicht gefördert.</p>` : `<dl class="wr-kv">
      ${kv("Förderung", fmt(m.proStunde, m.proStunde < 100 ? 1 : 0) + " Stück/h", "Technik " + p.tech[rar] + ", mit deiner Wartung")}
      ${kv("Laufzeit", stunden(m.stunden), m.leer ? "Dann ist das Vorkommen leer" : "Dann endet die Pacht")}
      ${kv("Ausbeute", fmt(m.foerder) + " Stück")}
      ${kv("Baukosten", eur(m.bau), "Bei " + p.minen + " Minen, jede weitere +" + fmt((D.mine.growth - 1) * 100) + " %")}
      ${kv("Unterhalt", eur(m.unterhalt), "Für die ganze Laufzeit")}
      ${kv("Wartung", p.fernwartung ? eur(m.wartung) : "gratis", p.fernwartung ? m.wartungen + "× aus der Ferne" : "Vor Ort kostenlos")}
      ${kv("<b>Kosten je Rohstein</b>", `<b>${eur(m.jeStein, 2)}</b>`)}
      ${kv("<b>Gewinn bei Rohverkauf</b>", `<b class="${NETZ(m.gewinn)}">${eurK(m.gewinnTag)} je Tag</b>`, eur(m.gewinn) + " je Mine")}
    </dl>` + (tn ? `<div class="wr-next"><b>Nächste Technik-Stufe: ${tn.neu}${tn.nameNeu !== tn.name ? " (" + tn.nameNeu + ")" : ""}</b><span>Kosten für ${D.rarityNames[rar]}: ${eur(tn.kosten)} und ${fmt(tn.kits)} Kits</span><span>${tn.plus > 0 ? `+${eurK(tn.plus)} je Mine und Tag, bezahlt sich bei ${p.minenSeltenheit} ${p.minenSeltenheit === 1 ? "Mine" : "Minen"} in etwa ${fmt(tn.tage, tn.tage < 10 ? 1 : 0)} Tagen` : "Bringt beim Rohverkauf gerade keinen Mehrgewinn"}</span></div>` : "");
    /* Produktion */
    $("wrProduktion").innerHTML = `<div class="table-scroll" tabindex="0"><table><thead><tr><th scope="col">Schritt</th><th scope="col">Zeit je Stück</th><th scope="col">Kosten</th><th scope="col">Mehrwert je Stück</th><th scope="col">Gewinn pro Stunde</th></tr></thead><tbody>${
      k.zeilen.filter((r) => r.fab).map((r) => `<tr><td>${r.name}<small>${r.fabName}${r.fab.plaetze > 1 ? " · " + r.fab.plaetze + " Plätze" : ""}${WogCalc.istSchmuck(r.st) ? " · " + D.metals[r.st].bars + " Barren" : ""}</small></td><td>${dauer(r.fab.sek)}</td><td>${eurK(r.kostenSchritt)}</td><td class="${r.mehr < 0 ? "wr-neg" : ""}">${eurK(r.mehr)}</td><td class="${r.proStunde < 0 ? "wr-neg" : ""}"><b>${eurK(r.proStunde)}</b></td></tr>`).join("")}</tbody></table></div>`;
    /* Markt */
    const menge = Math.max(1, num("wrMenge", 1, 100000));
    $("wrMarkt").innerHTML = `<div class="table-scroll" tabindex="0"><table><thead><tr><th scope="col">Verkauf als</th><th scope="col">Grundpreis</th><th scope="col">Preis jetzt</th><th scope="col">Zum vollen Preis</th><th scope="col">Ø bei ${fmt(menge)} Stück</th><th scope="col">Gewinn je Stein</th></tr></thead><tbody>${
      k.zeilen.map((r) => {
        const cap = marktMenge(g, r.st, p.spieler), avg = preis(g, r.st) * p.kurs * satSchnitt(p.sat, p.sat + menge * D.eco.ownWeight / cap), kostenNur = r.aktuell - r.erloes;
        return `<tr><td>${r.name}</td><td>${eur(r.preis)}</td><td>${eur(r.aktuell)}</td><td>${fmt(vollpreisMenge(g, r.st, p.sat, p.spieler))} Stück</td><td>${eur(avg)}</td><td class="${avg - kostenNur - k.mineKosten < 0 ? "wr-neg" : ""}"><b>${eurK(avg - kostenNur - k.mineKosten)}</b></td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="wr-fein">Der Markt erholt sich laufend: Verkaufter Druck halbiert sich bei ${g.name}-Schmuck etwa alle ${fmt(erholungH(g, "silber"), 1)} Stunden.</p>`;
  }
  /* Nur neu aufbauen, wenn sich etwas geändert hat: Sonst ginge ein Tipp auf einen Stein verloren,
     weil das Verlassen eines Eingabefelds die Tabelle mitten im Klick ersetzen würde. */
  let zuletzt = "";
  function render() {
    const p = werte(), sig = JSON.stringify([p, auswahl, $("wrKommend").checked, $("wrSort").value, $("wrMenge").value]);
    if (sig === zuletzt) return;
    zuletzt = sig;
    renderVergleich(p); renderDetail(p); $("wrKursWert").textContent = fmt(p.kurs * 100) + " %"; $("wrSatWert").textContent = fmt(p.sat * 100) + " %";
  }

  document.addEventListener("input", (e) => { if (e.target.closest && e.target.closest("[data-wr]")) render(); });
  document.addEventListener("change", (e) => { if (e.target.closest && e.target.closest("[data-wr]")) render(); });
  $("wrVergleich").addEventListener("click", (e) => {
    const b = e.target.closest(".wr-stein"); if (!b) return;
    auswahl = b.dataset.id; render();
    const ziel = $("wrDetail"); if (ziel) ziel.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("wrSpieler").value = D.players;
  $("wrStand").textContent = D.stand + " · Spiel " + D.version;
  render();
})(typeof window !== "undefined" ? window : globalThis);
