// Service worker : l'application s'ouvre sans réseau. Les fichiers sont servis depuis le cache
// puis rafraîchis en arrière-plan (la mise à jour apparaît au lancement suivant).
const CACHE = "coach-ismo-v98";
const FILES = ["./", "index.html", "app.js", "search.js", "db.js", "sync.js", "conflicts.js", "calendar.js", "carnet.js", "oussou.js", "venues.js", "stats.js", "routine_u13.js", "routines.js", "missions.js", "boxscore.js", "bilan.js", "fiche.js", "modal.js", "names.js", "presence.js", "numbers.js", "seancepdf.js", "logo-smh.png", "standings.js", "live.js", "scores.js", "matchs.js", "terrain.js", "suivi.js", "playbook.js", "schemas.js", "convoc.js", "logos.js", "logo-eybens.png", "logo-smhep.png", "ffbbtest.js", "ffbbimport.js", "todo.js", "competitions.js", "newmatches.js", "oppnotes.js", "calimport.js", "olympic.js", "convocsend.js", "indiv.js", "playbookbook.js", "playerpro.js", "fullscreen.js", "formation_data.js", "formation.js", "spell.js", "backup.js", "accueil.js", "claude.js", "importer.js", "icons.js", "barlow-400.woff2", "barlow-500.woff2", "barlow-600.woff2", "barlowc-600.woff2", "barlowc-700.woff2", "style.css", "config.js",
  "supabase-lib.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // Supabase : jamais en cache
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
