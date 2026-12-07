// Compétitions d'une équipe (brassage, phase 1, phase 2, coupe…) : parcours de la saison, classement par phase, passage de phase.
// La compétition « d'origine » d'une équipe a le même identifiant que l'équipe-saison : tout ce qui existait avant (matchs, classement) lui reste rattaché.
(function () {
  const h = (...a) => window.UI.h(...a), U = () => window.UI, K = () => window.CalUtil;
  const KINDS = { championnat: "Championnat / poule", brassage: "Brassage", coupe: "Coupe", autre: "Autre" };
  const STAT = { a_venir: "À venir", en_cours: "En cours", termine: "Terminée" };
  const RES = { montee: "Montée", maintien: "Maintien", descente: "Descente" };
  // Modèles de départ : à vérifier et modifier selon ta catégorie.
  const TEMPLATES = {
    "Régional jeunes (U13–U18)": [["Brassage", "brassage", null, "Classement général"], ["Phase 1", "championnat", 6, "Montée / descente selon le classement"], ["Phase 2", "championnat", null, "Poule selon le niveau atteint en phase 1"], ["Coupe", "coupe", null, "Élimination directe"]],
    "Départemental seniors": [["Phase 1", "championnat", 10, ""], ["Phase 2", "championnat", 10, ""], ["Coupe de l'Isère", "coupe", null, "Élimination directe"]],
    "Régional seniors": [["Phase 1", "championnat", 10, ""], ["Phase 2", "championnat", null, ""], ["Phases finales", "autre", null, ""]],
    "Sur mesure": [["Championnat", "championnat", null, ""]],
  };
  const sel = {};            // équipe-saison -> compétition affichée (id) ou "all"
  let seeded = false;

  const live = () => DB.live("competitions").catch(() => []);
  const byPos = (a, b) => (a.position ?? 0) - (b.position ?? 0) || String(a.created_at || "").localeCompare(String(b.created_at || ""));

  // Crée la compétition d'origine de chaque équipe (une seule fois, sans rien changer aux données existantes).
  async function ensureAll() {
    if (seeded) return; seeded = true;
    try {
      const [tss, all] = await Promise.all([DB.live("team_seasons"), DB.all("competitions")]);
      const known = new Set(all.map(c => c.id)), has = new Set(all.filter(c => !c.deleted_at).map(c => c.team_season_id));
      for (const ts of tss) {
        if (known.has(ts.id) || has.has(ts.id)) continue;
        await DB.save("competitions", { id: ts.id, team_season_id: ts.id, name: "Championnat", kind: "championnat", status: "en_cours", position: 0, poule: ts.standings_poule || null, standings_team: ts.standings_team || null, standings_rank: ts.standings_rank || null, standings_url: ts.standings_url || null, standings_at: ts.standings_at || null });
      }
    } catch (e) { seeded = false; }
  }
  async function list(tsId) { await ensureAll(); return (await live()).filter(c => c.team_season_id === tsId).sort(byPos); }
  function current(comps) { return comps.find(c => c.status === "en_cours") || [...comps].reverse().find(c => c.status === "termine") || comps[0] || null; }
  // « Équipe-saison » vue à travers une compétition : c'est ce que lisent le classement, l'import FFBB et la mise à jour automatique.
  function unit(comp, ts) {
    return { ...ts, id: comp.id, _ts: ts, _comp: comp, name: comp.name, standings_poule: comp.poule || null, standings_team: comp.standings_team || ts.standings_team || null,
      standings_rank: comp.standings_rank || null, standings_url: comp.standings_url || null, standings_at: comp.standings_at || null };
  }
  async function units() {
    await ensureAll();
    const [tss, comps] = await Promise.all([DB.live("team_seasons"), live()]), T = Object.fromEntries(tss.map(t => [t.id, t]));
    return comps.filter(c => T[c.team_season_id] && c.status === "en_cours").sort(byPos).map(c => unit(c, T[c.team_season_id]));
  }
  async function unitById(cid) {
    await ensureAll();
    const c = await DB.get("competitions", cid); if (!c || c.deleted_at) return null;
    const ts = await DB.get("team_seasons", c.team_season_id); return ts ? unit(c, ts) : null;
  }
  async function currentUnit(ts) { const c = current(await list(ts.id)); return c ? unit(c, ts) : ts; }
  const compIdOf = e => e.competition_id || e.team_season_id;
  const inUnit = (e, u) => u._ts ? e.team_season_id === u._ts.id && compIdOf(e) === u.id : e.team_season_id === u.id;
  async function defaultFor(tsId) { const c = current(await list(tsId)); return c ? c.id : null; }

  const played = (e, id) => e.kind === "match" && !e.deleted_at && e.status !== "annule" && compIdOf(e) === id;
  const nPlayed = (evs, c) => evs.filter(e => played(e, c.id) && e.score_us != null && e.score_them != null).length;

  async function save(c, patch) { const cur = await DB.get("competitions", c.id); await DB.save("competitions", { ...cur, ...patch }); }

  // ---------------------------------------------------- section « Parcours » de la page équipe
  async function section(ts, team, rerender) {
    const comps = await list(ts.id), evs = (await DB.live("events")).filter(e => e.team_season_id === ts.id && e.kind === "match");
    const cur = current(comps);
    if (!cur) return window.Standings ? Standings.card(ts, team, rerender) : null;
    const multi = comps.length > 1;
    let pick = sel[ts.id]; if (pick !== "all" && !comps.some(c => c.id === pick)) pick = cur.id;
    const choose = id => () => { sel[ts.id] = id; rerender(); };
    const nextC = comps.find(c => c.position > cur.position && c.status !== "termine");
    const stepper = multi ? h("div", { class: "csteps" }, comps.map(c => {
      const n = nPlayed(evs, c);
      return h("button", { type: "button", class: "cst " + (c.status === "termine" ? "done" : c.status === "en_cours" ? "cur" : "next") + (pick === c.id ? " pick" : ""), onclick: choose(c.id) },
        h("b", {}, c.name),
        h("span", {}, STAT[c.status] + (c.matches_planned ? " · " + n + " / " + c.matches_planned + " matchs" : n ? " · " + n + " match" + (n > 1 ? "s" : "") : "") + (c.result ? " · " + RES[c.result].toLowerCase() : "")),
        c.matches_planned && c.status === "en_cours" ? h("div", { class: "cbar" }, h("i", { style: "width:" + Math.min(100, Math.round(n / c.matches_planned * 100)) + "%" })) : null);
    })) : null;
    const head = h("section", { class: "card" },
      h("div", { class: "row" }, h("h3", { class: "tight" }, "Parcours de la saison"),
        h("div", { class: "btns" }, cur.status === "en_cours" && multi ? h("button", { class: "small", onclick: () => nextPhase(ts, comps, cur, rerender) }, "Passer à la phase suivante") : null,
          h("button", { class: "small ghost", onclick: () => U().setView({ name: "compFormat", tsId: ts.id }) }, "Format de la saison"))),
      stepper || h("p", { class: "sub" }, "Une seule compétition pour l'instant. Ouvre « Format de la saison » pour découper la saison en phases (brassage, phase 1, phase 2, coupe…)."),
      multi && cur.rule && pick === cur.id ? h("p", { class: "sub", style: "margin:8px 0 0" }, cur.name + " : " + cur.rule) : null);
    const chips = multi ? h("div", { class: "chips filter" }, h("button", { class: "chip" + (pick === "all" ? " on" : ""), onclick: choose("all") }, "Tout"),
      comps.map(c => h("button", { class: "chip" + (pick === c.id ? " on" : ""), onclick: choose(c.id) }, c.name + (c.status === "en_cours" ? " · en cours" : "")))) : null;
    let body;
    if (pick === "all") {
      body = h("section", { class: "card" }, h("h3", { class: "tight" }, "Classements de la saison"),
        comps.map(c => h("button", { class: "item btnitem", onclick: choose(c.id) }, h("div", { style: "flex:1;text-align:left" }, h("strong", {}, c.name), h("div", { class: "sub" }, c.standings_rank || (c.kind === "coupe" ? "Pas de classement" : "Classement non renseigné"))), Icon("chevR", 18))));
    } else {
      const c = comps.find(x => x.id === pick), u = unit(c, ts);
      body = [c.kind === "coupe" ? coupeNote(c) : null, window.Standings ? await Standings.card(u, team, rerender) : null];
    }
    const showEvs = evs.filter(e => pick === "all" || compIdOf(e) === pick).sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
    const C = Object.fromEntries(comps.map(c => [c.id, c]));
    const matches = showEvs.length ? h("section", { class: "card" }, h("h3", { class: "tight" }, "Matchs" + (pick !== "all" && multi ? " · " + (C[pick] || {}).name : "")),
      showEvs.map(e => h("button", { class: "item btnitem", onclick: () => U().setView({ name: "event", id: e.id }) },
        h("div", { style: "flex:1;text-align:left" }, h("strong", {}, "vs " + (e.opponent || "?")), h("div", { class: "sub" }, K().cap(K().dayFmt.format(new Date(e.starts_at))) + " · " + K().hm(e.starts_at) + (e.score_us != null ? " · " + e.score_us + " – " + e.score_them : ""))),
        multi && C[compIdOf(e)] ? h("span", { class: "pill" }, C[compIdOf(e)].name) : null))) : null;
    return [head, chips, body, matches];
  }
  function coupeNote(c) {
    const round = h("input", { placeholder: "ex. 1/8 de finale, éliminé", value: c.notes || "" });
    return h("section", { class: "card" }, h("h3", { class: "tight" }, "Parcours en coupe"), h("p", { class: "sub" }, "Pas de classement en coupe : note ici le tour atteint."), round,
      h("button", { class: "small", style: "margin-top:8px", onclick: async () => { await save(c, { notes: round.value.trim() || null, standings_rank: round.value.trim() || null }); U().toast("Enregistré."); } }, "Enregistrer"));
  }

  // ---------------------------------------------------- passage à la phase suivante
  function nextPhase(ts, comps, cur, rerender) {
    const nxt = comps.find(c => c.position > cur.position && c.status !== "termine");
    let res = "";
    const seg = h("div", { class: "seg2" }), draw = () => seg.replaceChildren(...[["montee", "Montée"], ["maintien", "Maintien"], ["descente", "Descente"], ["", "Pas de changement"]].map(([k, l]) => h("button", { type: "button", class: "chip" + (res === k ? " on" : ""), onclick: () => { res = k; draw(); } }, l)));
    draw();
    const lvl = h("input", { placeholder: "ex. R2", value: nxt ? nxt.level || "" : "" });
    const poule = h("input", { placeholder: "Colle le lien FFBB ou le numéro de la poule", value: nxt && nxt.poule || "" }), me = h("input", { value: (nxt && nxt.standings_team) || cur.standings_team || ts.standings_team || "" });
    const name = h("input", { value: nxt ? nxt.name : "Phase suivante" });
    const body = h("div", {}, h("p", { class: "sub" }, "Le classement de « " + cur.name + " » est gardé dans l'historique."),
      U().field("Résultat de " + cur.name, seg), U().field("Niveau dans la phase suivante (facultatif)", lvl), nxt ? null : U().field("Nom de la phase suivante", name),
      U().field("Lien ou numéro de la poule de la phase suivante", poule), U().field("Équipe affichée dans le classement (si le nom change)", me),
      h("p", { class: "sub" }, "Ensuite : les nouveaux matchs vont dans la nouvelle phase, le classement repart de zéro, les anciennes phases restent consultables."));
    window.Modal.open({ title: "Terminer " + cur.name + " et passer à la suite", body, actions: [{ label: "Annuler", close: true }, { label: "Changer de phase", primary: true, onclick: async () => {
      const pid = poule.value.trim() ? window.Standings.pouleId(poule.value) : null;
      if (poule.value.trim() && !pid) { U().toast("Je ne trouve pas de numéro de poule dans ce lien."); return false; }
      await save(cur, { status: "termine", result: res || null });
      const patch = { status: "en_cours", level: lvl.value.trim() || null, poule: pid, standings_team: me.value.trim() || null };
      if (nxt) await save(nxt, patch);
      else await DB.save("competitions", { team_season_id: ts.id, name: name.value.trim() || "Phase suivante", kind: "championnat", position: cur.position + 1, ...patch });
      sel[ts.id] = null; U().toast("C'est parti pour la suite."); rerender(); return true;
    }, close: true }] });
  }

  // ---------------------------------------------------- écran « Format de la saison »
  async function applyPhases(tsId, specs, curIdx) {
    const comps = await list(tsId), evs = await DB.live("events"), legacy = comps.find(c => c.id === tsId) || comps[0];
    for (const c of comps) if (c !== legacy && !evs.some(e => e.competition_id === c.id)) await DB.remove("competitions", await DB.get("competitions", c.id));
    const keep = comps.filter(c => c !== legacy && evs.some(e => e.competition_id === c.id));
    let pos = 0;
    for (let i = 0; i < specs.length; i++) {
      const [name, kind, n, rule] = specs[i], status = i < curIdx ? "termine" : i === curIdx ? "en_cours" : "a_venir", base = { name, kind, matches_planned: n, rule: rule || null, status, position: pos++ };
      if (i === curIdx && legacy) await save(legacy, base); else await DB.save("competitions", { team_season_id: tsId, ...base });
    }
    for (const c of keep) await save(c, { position: pos++ });
  }
  async function formatView(v) {
    const tsId = v.tsId, ts = await DB.get("team_seasons", tsId), team = ts ? await DB.get("teams", ts.team_id) : null;
    if (!ts) { U().setView({ name: "home" }); return []; }
    const comps = await list(tsId), rerender = () => U().setView({ name: "compFormat", tsId }), back = () => U().setView({ name: "team", id: tsId });
    const evs = await DB.live("events");
    const tplSel = h("select", {}, h("option", { value: "" }, "— choisir un modèle —"), Object.keys(TEMPLATES).map(k => h("option", { value: k }, k)));
    const curSel = h("select", {});
    const refill = () => { const t = TEMPLATES[tplSel.value] || []; curSel.replaceChildren(...t.map((x, i) => h("option", { value: i }, x[0]))); };
    tplSel.addEventListener("change", refill);
    const move = async (c, d) => { const o = comps[comps.indexOf(c) + d]; if (!o) return; await save(c, { position: o.position }); await save(o, { position: c.position }); rerender(); };
    const row = (c, i) => {
      const name = h("input", { value: c.name, style: "min-width:0" }), kind = h("select", {}, Object.entries(KINDS).map(([k, l]) => h("option", { value: k, selected: c.kind === k }, l))),
        n = h("input", { type: "number", min: 0, placeholder: "matchs", value: c.matches_planned ?? "", style: "width:80px" }), st = h("select", {}, Object.entries(STAT).map(([k, l]) => h("option", { value: k, selected: c.status === k }, l))),
        rule = h("input", { placeholder: "Règle (ex. 1er → montée)", value: c.rule || "", style: "min-width:0" }), n0 = evs.filter(e => e.competition_id === c.id || (!e.competition_id && c.id === tsId && e.team_season_id === tsId)).length;
      const commit = async () => { await save(c, { name: name.value.trim() || c.name, kind: kind.value, matches_planned: n.value === "" ? null : Math.max(0, +n.value), status: st.value, rule: rule.value.trim() || null }); };
      [name, kind, n, st, rule].forEach(x => x.addEventListener("change", async () => { await commit(); if (x === st && st.value === "en_cours") for (const o of comps) if (o !== c && o.status === "en_cours") await save(o, { status: "termine" }); rerender(); }));
      return h("div", { class: "fmtrow" }, h("div", { class: "num2" }, String(i + 1)), h("div", { class: "fmtf" }, name, h("div", { class: "btns wrap" }, kind, n, st), rule,
        n0 ? h("span", { class: "sub" }, n0 + " match" + (n0 > 1 ? "s" : "") + " rattaché" + (n0 > 1 ? "s" : "")) : null),
        h("div", { class: "acts" }, i > 0 ? h("button", { class: "ghost icononly", "aria-label": "Monter", onclick: () => move(c, -1) }, Icon("up", 16)) : null, i < comps.length - 1 ? h("button", { class: "ghost icononly", "aria-label": "Descendre", onclick: () => move(c, 1) }, Icon("down", 16)) : null,
          c.id !== tsId && !n0 ? h("button", { class: "ghost icononly danger", "aria-label": "Supprimer", onclick: async () => { await DB.remove("competitions", await DB.get("competitions", c.id)); rerender(); } }, Icon("trash", 16)) : null));
    };
    return [
      h("button", { class: "small ghost back", onclick: back }, Icon("chevL", 18), team ? team.name : "Équipe"),
      h("h2", {}, "Format de la saison"), h("p", { class: "sub" }, "Comment la saison est découpée pour cette équipe. Tu gardes la main : chaque phase se modifie."),
      h("section", { class: "card" }, h("h3", { class: "tight" }, "Partir d'un modèle"), U().field("Modèle", tplSel), U().field("Phase en cours en ce moment (garde tes matchs et ton classement actuels)", curSel),
        h("button", { class: "small", onclick: async () => { const t = TEMPLATES[tplSel.value]; if (!t) { U().toast("Choisis un modèle."); return; }
          if (comps.length > 1 && !confirm("Remplacer le découpage actuel par ce modèle ? Les phases qui ont déjà des matchs sont gardées.")) return;
          await applyPhases(tsId, t, +curSel.value || 0); U().toast("Format appliqué. Vérifie les phases ci-dessous."); rerender(); } }, "Appliquer ce modèle")),
      h("section", { class: "card" }, h("h3", { class: "tight" }, "Phases de la saison"), h("div", { class: "fmt" }, comps.map(row)),
        h("button", { class: "small ghost", style: "margin-top:10px", onclick: async () => { await DB.save("competitions", { team_season_id: tsId, name: "Nouvelle phase", kind: "championnat", status: "a_venir", position: comps.reduce((m, c) => Math.max(m, c.position || 0), -1) + 1 }); rerender(); } }, Icon("plus", 16), "Ajouter une phase")),
      h("section", { class: "card" }, h("h3", { class: "tight" }, "Même format pour une autre équipe ?"), h("p", { class: "sub" }, "Copie ce découpage vers d'autres équipes (leurs matchs et classements actuels sont gardés)."),
        h("button", { class: "small ghost", onclick: () => copyTo(ts, comps, rerender) }, Icon("copy", 16), "Copier vers d'autres équipes")),
    ];
  }
  async function copyTo(ts, comps, rerender) {
    const all = (await U().loadTeams()).filter(x => x.ts.id !== ts.id), boxes = all.map(x => ({ x, c: h("input", { type: "checkbox" }) }));
    const body = h("div", {}, h("p", { class: "sub" }, "Chaque équipe reprend les phases, avec son propre lien de poule à renseigner ensuite. La première phase « en cours » reste celle de ses matchs actuels."),
      boxes.map(({ x, c }) => h("label", { class: "check", style: "display:flex;gap:8px;margin:8px 0" }, c, h("span", {}, x.team.name))));
    window.Modal.open({ title: "Copier le format", body, actions: [{ label: "Annuler", close: true }, { label: "Copier", primary: true, close: true, onclick: async () => {
      const specs = comps.map(c => [c.name, c.kind, c.matches_planned ?? null, c.rule || ""]), idx = Math.max(0, comps.findIndex(c => c.status === "en_cours"));
      let n = 0; for (const { x, c } of boxes) if (c.checked) { await applyPhases(x.ts.id, specs, idx); n++; }
      U().toast(n ? "Format copié sur " + n + " équipe(s)." : "Aucune équipe cochée."); rerender();
    } }] });
  }

  window.Comp = { list, units, unit, unitById, currentUnit, current, compIdOf, inUnit, defaultFor, ensureAll, section, KINDS, STAT };
  Object.assign(window.Views, { compFormat: formatView });
  setTimeout(ensureAll, 1500);
})();
