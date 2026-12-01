// Test de la connexion FFBB, lancé depuis ta tablette : dit si le problème vient du réseau, du service ou de la FFBB.
(function () {
  const h = (...a) => window.UI.h(...a);
  const HOST = "https://ffbb-api.desimone.fr/", API = HOST + "api/v1/poule/";
  const ms = t => (t < 1000 ? Math.round(t) + " ms" : (t / 1000).toFixed(1).replace(".", ",") + " s");
  async function timed(url, opt) {
    const c = new AbortController(), t0 = performance.now(), to = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(url, { ...opt, signal: c.signal }); return { r, t: performance.now() - t0 }; }
    catch (e) { return { err: e.name === "AbortError" ? "pas de réponse après 15 s" : String(e.message || e), t: performance.now() - t0 }; }
    finally { clearTimeout(to); }
  }
  // Accès aux données : direct d'abord ; si le navigateur bloque la réponse (CORS), on passe par un relais public (données de poule publiques).
  const CFG = window.COACH_CONFIG || {};
  const RELAY = ["ton relais Supabase", u => CFG.SUPABASE_URL + "/functions/v1/ffbb?path=" + encodeURIComponent(u.replace(HOST + "api/v1/", ""))];
  const RELAY2 = ["ton relais Supabase (avec clé)", RELAY[1], { apikey: CFG.SUPABASE_KEY, authorization: "Bearer " + CFG.SUPABASE_KEY }];
  const PROXIES = [RELAY, RELAY2, ["allorigins", u => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u)]];
  async function json(url) {
    const errs = [];
    const routes = [["direct", u => u], ...PROXIES];
    for (const [name, mk, hd] of routes) {
      const q = await timed(mk(url), { headers: { accept: "application/json", ...(hd || {}) } });
      if (q.err) { errs.push(name + " : " + q.err); continue; }
      if (!q.r.ok) { errs.push(name + " : HTTP " + q.r.status); continue; }
      try { return { json: await q.r.json(), via: name }; } catch (e) { errs.push(name + " : réponse illisible"); }
    }
    throw new Error(errs.join(" ; "));
  }
  async function run(poule) {
    const out = h("pre", { class: "diag", style: "white-space:pre-wrap;max-height:50vh;overflow:auto" }, "Test en cours…");
    const verdict = h("p", { style: "font-weight:600" }, "");
    let report = "";
    const log = s => { report += s + "\n"; out.textContent = report; };
    const m = window.Modal.open({ title: "Test de la connexion FFBB", body: h("div", {}, verdict, out), actions: [
      { label: "Copier le rapport", onclick: async () => { try { await navigator.clipboard.writeText(report); window.UI.toast("Rapport copié."); } catch (e) { window.UI.toast("Copie impossible."); } return false; } },
      { label: "Fermer", primary: true, close: true }] });
    log("Date : " + new Date().toLocaleString("fr-FR") + "\nRéseau de la tablette : " + (navigator.onLine ? "connectée" : "HORS LIGNE"));
    if (!navigator.onLine) { verdict.textContent = "La tablette est hors connexion : active le Wi-Fi ou les données mobiles."; return; }
    // 1) le service est-il joignable ?
    const a = await timed(HOST, { mode: "no-cors" });
    log("\n1) Service FFBB (ffbb-api.desimone.fr) : " + (a.err ? "INJOIGNABLE — " + a.err : "joignable (" + ms(a.t) + ")"));
    // 1b) le relais Supabase est-il installé ?
    for (const [lbl, hd] of [["sans clé", {}], ["avec clé", { apikey: CFG.SUPABASE_KEY, authorization: "Bearer " + CFG.SUPABASE_KEY }]]) {
      const rp = await timed(CFG.SUPABASE_URL + "/functions/v1/ffbb?path=ping", { headers: hd });
      let body = ""; if (rp.r) { try { body = (await rp.r.text()).slice(0, 140); } catch (e) {} }
      log("\n1b) Relais Supabase « ffbb » (" + lbl + ") : " + (rp.err ? "NON JOIGNABLE — " + rp.err : rp.r.status === 400 ? "installé et actif ✓" : "HTTP " + rp.r.status + " — " + body));
    }
    // 2) la poule
    if (!poule) { log("\n2) Aucun numéro de poule renseigné."); verdict.textContent = "Renseigne d'abord le numéro de la poule."; return; }
    const res = [];
    const np = await timed(API + poule, { mode: "no-cors" });
    log("\n2.0) Le service répond-il à la requête de la poule ? " + (np.err ? "NON — " + np.err : "OUI (réponse reçue en " + ms(np.t) + ", mais le navigateur n'a pas le droit de la lire : blocage CORS côté service)"));
    for (const [name, mk, hd] of PROXIES) {
      const q = await timed(mk(API + poule), { headers: { accept: "application/json", ...(hd || {}) } });
      let line = "\n2) Via " + (name === "allorigins" ? "le relais allorigins" : name) + " : ";
      if (q.err) line += "échec — " + q.err; else if (!q.r.ok) line += "HTTP " + q.r.status; else { try { const j = await q.r.json(); const rows = window.Standings ? Standings.parse(j) : null, mm = window.Standings ? (Standings.parseMatches(j) || []) : []; line += "OK en " + ms(q.t) + " · " + (j.degraded ? "dégradé · " : "") + "classement : " + (rows ? rows.length + " équipes" : "vide") + " · rencontres : " + mm.length; if (rows || mm.length) res.push({ k: "ok", via: name }); } catch (e) { line += "réponse illisible"; } }
      log(line);
    }
    for (let i = 1; i <= 1; i++) {
      const q = await timed(API + poule, { headers: { accept: "application/json" } });
      let line = "\n2." + i + ") Poule " + poule + " : ";
      if (q.err) { res.push({ k: "net", e: q.err }); line += "ÉCHEC — " + q.err; }
      else if (!q.r.ok) { res.push({ k: "http", s: q.r.status }); line += "HTTP " + q.r.status + " (" + ms(q.t) + ")"; }
      else {
        let j = null; try { j = await q.r.json(); } catch (e) { line += "réponse illisible (pas du JSON) "; }
        const rows = j && window.Standings ? Standings.parse(j) : null, ms2 = j && window.Standings ? (Standings.parseMatches(j) || []) : [];
        const empty = !j || j.degraded || (!rows && !ms2.length);
        res.push({ k: empty ? "empty" : "ok" });
        line += "HTTP " + q.r.status + " en " + ms(q.t) + " · " + (j && j.degraded ? "mode dégradé (la FFBB n'a pas répondu au service) · " : "") + "classement : " + (rows ? rows.length + " équipes" : "vide") + " · rencontres : " + ms2.length;
      }
      log(line);
      if (res[res.length - 1].k === "ok") break;
      if (i < 3) await new Promise(r => setTimeout(r, 2500));
    }
    const last = res[res.length - 1];
    let v;
    const via = res.find(x => x.via);
    if (res.some(x => x.k === "ok" && !x.via)) v = "✔ La connexion fonctionne : les données sont bien reçues. Touche « Mettre à jour maintenant ».";
    else if (via) v = "✔ Accès direct bloqué par le service (CORS), mais ça passe par le relais " + via.via + " : l'appli l'utilise maintenant automatiquement. Touche « Mettre à jour maintenant ».";
    else if (a.err) v = "✘ Ta tablette n'atteint pas le service FFBB (réseau, DNS, VPN ou bloqueur de publicités). Essaie un autre Wi-Fi ou les données mobiles, et désactive le bloqueur pour cette appli.";
    else if (last.k === "net") v = "✘ Le service est joignable mais refuse la requête de l'appli (" + last.e + "). Souvent une panne ou un changement du service : rien à régler chez toi.";
    else if (last.k === "http") v = "✘ Le service répond avec une erreur HTTP " + last.s + (last.s >= 500 ? " : il est en panne de son côté." : last.s === 404 ? " : cette poule n'existe pas (vérifie le numéro)." : last.s === 429 ? " : trop de demandes, réessaie dans quelques minutes." : ".");
    else v = "✘ Le service répond, mais sans données : c'est la FFBB (la source) qui ne lui répond pas. Rien à faire de ton côté : l'appli garde les dernières données reçues et réessaie plus tard.";
    verdict.textContent = v; log("\nConclusion : " + v);
  }
  window.FfbbTest = { run };
  window.FfbbFetch = { json };
})();
