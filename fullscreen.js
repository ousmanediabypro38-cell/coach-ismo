// Plein écran pour la saisie des stats : on masque le bandeau (accueil, équipes…) pour avoir toute la tablette.
(function () {
  const VIEWS = ["match", "boxEntry", "playtime", "matchBilan", "teamStats"];
  let on = false, btn = null;
  const setFs = v => {
    on = v; document.body.classList.toggle("fs", v); draw();
    try { if (v && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => {}); else if (!v && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); } catch (e) {}
  };
  function draw() {
    if (!btn) { btn = document.createElement("button"); btn.id = "fsbtn"; btn.type = "button"; btn.addEventListener("click", () => setFs(!on)); document.body.append(btn); }
    btn.textContent = on ? "Quitter le plein écran" : "Plein écran"; btn.setAttribute("aria-label", btn.textContent);
  }
  function sync(name) {
    const ok = VIEWS.includes(name);
    if (!ok && on) setFs(false);
    draw(); btn.style.display = ok ? "" : "none";
  }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && on) { on = false; document.body.classList.remove("fs"); draw(); } });
  window.FS = { sync, set: setFs, get on() { return on; } };
})();
