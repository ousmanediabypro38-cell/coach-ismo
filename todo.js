// Matchs à compléter : rencontres jouées dont le score n'est pas renseigné ou dont les stats n'ont pas été saisies.
(function () {
  const h = (...a) => window.UI.h(...a), U = () => window.UI, K = () => window.CalUtil;
  const flt = { team: "", what: "" };

  async function list() {
    const [teams, events, stints, boxes, acts] = await Promise.all([U().loadTeams(), DB.live("events"), DB.live("match_stints"), DB.live("match_boxscores").catch(() => []), DB.live("match_actions").catch(() => [])]);
    const T = Object.fromEntries(teams.map(x => [x.ts.id, x.team.name]));
    const has = new Set([...stints, ...boxes, ...acts].map(x => x.event_id));
    const now = Date.now();
    const rows = events.filter(e => e.kind === "match" && e.starts_at && e.status !== "annule" && T[e.team_season_id] && new Date(e.starts_at).getTime() < now - 2 * 3600e3)
      .map(e => ({ e, team: T[e.team_season_id], noScore: e.score_us == null || e.score_them == null, noStats: !has.has(e.id) && !e.live && !e.forfait }))
      .filter(r => r.noScore || r.noStats).sort((a, b) => a.e.starts_at.localeCompare(b.e.starts_at));
    return { rows, teams: [...new Set(teams.map(x => x.team.name))] };
  }

  async function view() {
    const { rows, teams } = await list();
    const rerender = () => U().setView({ name: "matchTodo" });
    const shown = rows.filter(r => (!flt.team || r.team === flt.team) && (!flt.what || (flt.what === "score" ? r.noScore : r.noStats)));
    const chip = (on, l, f) => h("button", { class: "chip" + (on ? " on" : ""), onclick: () => { f(); rerender(); } }, l);
    return [
      h("div", { class: "row" }, h("div", {}, h("h2", {}, "Matchs à compléter"), h("p", { class: "sub" }, rows.length ? rows.length + " match(s) joué(s) avec un score ou des stats manquants, du plus ancien au plus récent." : "Tout est à jour.")),
        h("div", { class: "btns" }, h("button", { class: "small", onclick: async e => { e.currentTarget.disabled = true; try { await window.Standings.refreshAll(); } finally { rerender(); } } }, Icon("refresh", 18), "Mettre à jour les poules"), h("button", { class: "ghost", onclick: () => U().setView({ name: "cal" }) }, Icon("calendar", 18), "Calendrier"))),
      h("div", { class: "chips filter" }, chip(!flt.what, "Tous", () => flt.what = ""), chip(flt.what === "score", "Score manquant (" + rows.filter(r => r.noScore).length + ")", () => flt.what = "score"), chip(flt.what === "stats", "Stats non saisies (" + rows.filter(r => r.noStats).length + ")", () => flt.what = "stats")),
      teams.length > 1 ? h("div", { class: "chips filter" }, chip(!flt.team, "Toutes les équipes", () => flt.team = ""), teams.map(t => chip(flt.team === t, t, () => flt.team = t))) : null,
      shown.length ? h("section", { class: "card" }, shown.map(r => {
        const e = r.e, us = h("input", { type: "number", min: 0, inputmode: "numeric", placeholder: "Nous", style: "width:76px" }), them = h("input", { type: "number", min: 0, inputmode: "numeric", placeholder: "Eux", style: "width:76px" });
        us.classList.add("nospell"); them.classList.add("nospell");
        return h("div", { class: "item", style: "flex-wrap:wrap;gap:10px" },
          h("div", { style: "flex:1;min-width:210px" }, h("strong", {}, r.team + (e.opponent ? " — " + e.opponent : "")),
            h("div", { class: "sub" }, K().cap(K().dayFmt.format(new Date(e.starts_at))) + " · " + K().hm(e.starts_at)),
            h("div", { class: "chips" }, r.noScore ? h("span", { class: "pill bad" }, "Score manquant") : h("span", { class: "pill ok" }, "Score " + e.score_us + " – " + e.score_them), e.forfait ? h("span", { class: "pill warn" }, e.forfait === "adverse" ? "Forfait adverse" : "Notre forfait") : r.noStats ? h("span", { class: "pill warn" }, "Stats non saisies") : h("span", { class: "pill ok" }, "Stats saisies"))),
          h("div", { class: "btns wrap", style: "align-items:center" },
            r.noScore ? [us, them, h("button", { class: "small", onclick: async () => {
              if (us.value === "" || them.value === "") { U().toast("Écris les deux scores."); return; }
              const c = await DB.get("events", e.id); c.score_us = Math.max(0, +us.value); c.score_them = Math.max(0, +them.value); c.status = "joue"; await DB.save("events", c); U().toast("Score enregistré."); rerender(); } }, "Valider")] : null,
            r.noScore ? [h("button", { class: "small ghost", onclick: async () => { const c = await DB.get("events", e.id); Object.assign(c, { forfait: "adverse", score_us: 20, score_them: 0, status: "joue" }); await DB.save("events", c); U().toast("Forfait adverse enregistré (20–0)."); rerender(); } }, "Forfait adverse"),
              h("button", { class: "small ghost", onclick: async () => { const c = await DB.get("events", e.id); Object.assign(c, { forfait: "nous", score_us: 0, score_them: 20, status: "joue" }); await DB.save("events", c); U().toast("Notre forfait enregistré (0–20)."); rerender(); } }, "Notre forfait")] : null,
            h("button", { class: "small ghost", onclick: () => U().setView({ name: "match", id: e.id }) }, Icon("ball", 16), r.noStats ? "Saisir les stats" : "Feuille de match")));
      })) : U().empty("check", rows.length ? "Rien dans ce filtre" : "Tout est à jour", rows.length ? "Change de filtre pour voir les autres matchs." : "Tous les matchs joués ont leur score et leurs stats.", null),
    ];
  }
  window.TodoUtil = { list };
  Object.assign(window.Views, { matchTodo: view });
})();
