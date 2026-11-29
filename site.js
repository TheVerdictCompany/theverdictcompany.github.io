/* Handy-Menü und Unterleiste: Knopf „Menü“ öffnet und schließt die Hauptnavigation. Ohne JavaScript bleibt das Menü als Leiste sichtbar. */
(function () {
  "use strict";
  // Unterleiste je Spiel: aktiven Reiter am Handy in den sichtbaren Bereich schieben
  var reiter = document.querySelector(".sub-nav nav a[aria-current]"), leiste = reiter && reiter.closest(".wrap");
  if (leiste && leiste.scrollWidth > leiste.clientWidth) {
    var r = reiter.getBoundingClientRect(), l = leiste.getBoundingClientRect();
    if (r.right > l.right - 24) leiste.scrollLeft += r.right - l.right + 40;
  }
  var kopf = document.querySelector(".site-header"), knopf = kopf && kopf.querySelector(".menu-btn"), menue = document.getElementById("hauptmenue");
  if (!kopf || !knopf || !menue) return;
  function setze(offen, fokus) {
    kopf.classList.toggle("offen", offen);
    knopf.setAttribute("aria-expanded", offen ? "true" : "false");
    knopf.querySelector(".menu-label").textContent = offen ? "Schließen" : "Menü";
    if (offen && fokus) { var a = menue.querySelector("a"); if (a) a.focus(); }
    if (!offen && fokus) knopf.focus();
  }
  knopf.addEventListener("click", function () { setze(!kopf.classList.contains("offen"), false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && kopf.classList.contains("offen")) setze(false, true); });
  document.addEventListener("click", function (e) { if (kopf.classList.contains("offen") && !kopf.contains(e.target)) setze(false, false); });
  menue.addEventListener("click", function (e) { if (e.target.closest("a")) setze(false, false); });
  // Breites Fenster: Menü-Zustand zurücksetzen
  var mq = window.matchMedia("(min-width: 1101px)");
  var zu = function () { if (mq.matches) setze(false, false); };
  if (mq.addEventListener) mq.addEventListener("change", zu); else if (mq.addListener) mq.addListener(zu);
})();
