// Matchs à compléter : rencontres jouées dont le score n'est pas renseigné ou dont les stats n'ont pas été saisies.
(function () {
  const h = (...a) => window.UI.h(...a), U = () => window.UI, K = () => window.CalUtil;
  const flt = { team: "", what: "", phase: "" };

  async function list() {
    const [teams, events, stints, boxes, acts, miss] = await Promise.all([U().loadTeams(), DB.live("events"), DB.live("match_stints"), DB.live("match_boxscores").catch(() => []), DB.live("match_actions").catch(() => []), DB.live("match_missions").catch(() => [])]);
    const unrated = {}; miss.forEach(m => { if (!m.result) unrated[m.event_id] = (unrated[m.event_id] || 0) + 1; });
    const T = Object.fromEntries(teams.map(x => [x.ts.id, x.team.name]));
    const has = new Set([...stints, ...boxes, ...acts].map(x => x.event_id));
    const now = Date.now();
    const comps = {}; if (window.Comp) for (const x of teams) comps[x.ts.id] = await window.Comp.list(x.ts.id);
    const PN = Object.fromEntries(Object.values(comps).flat().map(c => [c.id, c.name]));
    const allRows = events.filter(e => e.kind === "match" && e.starts_at && e.status !== "annule" && T[e.team_season_id] && new Date(e.starts_at).getTime() < now - 2 * 3600e3)
      .map(e => ({ e, team: T[e.team_season_id], phases: comps[e.team_season_id] || [], phase: window.Comp ? window.Comp.compIdOf(e) : null, phaseName: PN[window.Comp ? window.Comp.compIdOf(e) : e.team_season_id] || "", noScore: e.score_us == null || e.score_them == null, na: !!e.stats_na, noStats: !has.has(e.id) && !e.live && !e.forfait && !e.stats_na, noMis: unrated[e.id] || 0 }))
      .sort((a, b) => a.e.starts_at.localeCompare(b.e.starts_at));
    const rows = allRows.filter(r => r.noScore || r.noStats || r.noMis || r.na);
    return { rows, allRows, teams: [...new Set(teams.map(x => x.team.name))] };
  }

  async function view() {
    const { rows, allRows, teams } = await list();
    const rerender = () => U().setView({ name: "matchTodo" });
    const act = rows.filter(r => r.noScore || r.noStats || r.noMis), nNa = rows.filter(r => r.na).length;
    const base = flt.what === "all" ? allRows : flt.what === "na" ? rows.filter(r => r.na) : act;
    const phNames = [...new Set(allRows.filter(r => !flt.team || r.team === flt.team).flatMap(r => r.phases.map(c => c.name)))];
    if (flt.phase && !phNames.includes(flt.phase)) flt.phase = "";
    const shown = base.filter(r => (!flt.team || r.team === flt.team) && (!flt.phase || r.phaseName === flt.phase) && (!flt.what || flt.what === "all" || flt.what === "na" || (flt.what === "score" ? r.noScore : flt.what === "stats" ? r.noStats : r.noMis)));
    const chip = (on, l, f) => h("button", { class: "chip" + (on ? " on" : ""), onclick: () => { f(); rerender(); } }, l);
    return [
      h("div", { class: "row" }, h("div", {}, h("h2", {}, "Matchs à compléter"), h("p", { class: "sub" }, act.length ? act.length + " match(s) joué(s) à compléter (score, stats ou missions), du plus ancien au plus récent." : "Tout est à jour.")),
        h("div", { class: "btns" }, h("button", { class: "small", onclick: async e => { e.currentTarget.disabled = true; try { await window.Standings.refreshAll(); } finally { rerender(); } } }, Icon("refresh", 18), "Mettre à jour les poules"), h("button", { class: "ghost", onclick: () => U().setView({ name: "cal" }) }, Icon("calendar", 18), "Calendrier"))),
      h("div", { class: "chips filter" }, chip(!flt.what, "Tous", () => flt.what = ""), chip(flt.what === "score", "Score manquant (" + rows.filter(r => r.noScore).length + ")", () => flt.what = "score"), chip(flt.what === "stats", "Stats non saisies (" + rows.filter(r => r.noStats).length + ")", () => flt.what = "stats"), chip(flt.what === "mis", "Missions à évaluer (" + rows.filter(r => r.noMis).length + ")", () => flt.what = "mis"), nNa ? chip(flt.what === "na", "Stats impossibles (" + nNa + ")", () => flt.what = "na") : null, chip(flt.what === "all", "Tous les matchs joués (" + allRows.length + ")", () => flt.what = "all")),
      teams.length > 1 ? h("div", { class: "chips filter" }, chip(!flt.team, "Toutes les équipes", () => flt.team = ""), teams.map(t => chip(flt.team === t, t, () => flt.team = t))) : null,
      phNames.length > 1 ? h("div", { class: "chips filter" }, chip(!flt.phase, "Toutes les phases", () => flt.phase = ""), phNames.map(n => chip(flt.phase === n, n, () => flt.phase = n))) : null,
      shown.length ? h("section", { class: "card" }, shown.map(r => {
        const e = r.e, us = h("input", { type: "number", min: 0, inputmode: "numeric", placeholder: "Nous", style: "width:76px" }), them = h("input", { type: "number", min: 0, inputmode: "numeric", placeholder: "Eux", style: "width:76px" });
        us.classList.add("nospell"); them.classList.add("nospell");
        return h("div", { class: "item", style: "flex-wrap:wrap;gap:10px" },
          h("div", { style: "flex:1;min-width:210px" }, h("strong", {}, r.team + (e.opponent ? " — " + e.opponent : "")),
            h("div", { class: "sub" }, K().cap(K().dayFmt.format(new Date(e.starts_at))) + " · " + K().hm(e.starts_at)),
            r.phases.length > 1 ? h("div", { class: "phrow" }, h("span", { class: "sub" }, "Phase : "), h("select", { class: "phsel", "aria-label": "Phase de ce match", onchange: async ev => { const c = await DB.get("events", e.id); c.competition_id = ev.target.value || null; await DB.save("events", c); U().toast("Match classé dans « " + (r.phases.find(p => p.id === ev.target.value) || {}).name + " »."); rerender(); } },
              r.phases.map(p => h("option", { value: p.id, selected: p.id === r.phase }, p.name)))) : null,
            h("div", { class: "chips" }, r.noScore ? h("span", { class: "pill bad" }, "Score manquant") : h("span", { class: "pill ok" }, "Score " + e.score_us + " – " + e.score_them), e.forfait ? h("span", { class: "pill warn" }, e.forfait === "adverse" ? "Forfait adverse" : "Notre forfait") : r.na ? h("span", { class: "pill" }, "Stats impossibles") : r.noStats ? h("span", { class: "pill warn" }, "Stats non saisies") : h("span", { class: "pill ok" }, "Stats saisies"), r.noMis ? h("span", { class: "pill warn" }, "Missions à évaluer (" + r.noMis + ")") : null)),
          h("div", { class: "btns wrap", style: "align-items:center" },
            r.noScore ? [us, them, h("button", { class: "small", onclick: async () => {
              if (us.value === "" || them.value === "") { U().toast("Écris les deux scores."); return; }
              const c = await DB.get("events", e.id); c.score_us = Math.max(0, +us.value); c.score_them = Math.max(0, +them.value); c.status = "joue"; await DB.save("events", c); U().toast("Score enregistré."); rerender(); } }, "Valider")] : null,
            r.noScore ? [h("button", { class: "small ghost", onclick: async () => { const c = await DB.get("events", e.id); Object.assign(c, { forfait: "adverse", score_us: 20, score_them: 0, status: "joue" }); await DB.save("events", c); U().toast("Forfait adverse enregistré (20–0)."); rerender(); } }, "Forfait adverse"),
              h("button", { class: "small ghost", onclick: async () => { const c = await DB.get("events", e.id); Object.assign(c, { forfait: "nous", score_us: 0, score_them: 20, status: "joue" }); await DB.save("events", c); U().toast("Notre forfait enregistré (0–20)."); rerender(); } }, "Notre forfait")] : null,
            h("button", { class: "small ghost", onclick: () => U().setView({ name: "match", id: e.id }) }, Icon("ball", 16), r.noStats ? "Saisir les stats" : "Feuille de match"),
            r.noMis ? h("button", { class: "small ghost", onclick: () => U().setView({ name: "missions", id: e.id }) }, Icon("check", 16), "Évaluer les missions (" + r.noMis + ")") : null,
            r.noStats ? h("button", { class: "small ghost", onclick: async () => { const c = await DB.get("events", e.id); c.stats_na = true; await DB.save("events", c); U().toast("Noté : stats impossibles pour ce match."); rerender(); } }, "Stats impossibles") : null,
            r.na ? h("button", { class: "small ghost", onclick: async () => { const c = await DB.get("events", e.id); c.stats_na = false; await DB.save("events", c); U().toast("Le match revient dans « Stats non saisies »."); rerender(); } }, "Annuler « stats impossibles »") : null));
      })) : U().empty("check", act.length ? "Rien dans ce filtre" : "Tout est à jour", act.length ? "Change de filtre pour voir les autres matchs." : "Tous les matchs joués ont leur score, leurs stats et leurs missions évaluées.", null),
    ];
  }
  window.TodoUtil = { list };
  Object.assign(window.Views, { matchTodo: view });
})();
