// Import d'un calendrier de matchs (fichier ou texte collé) : crée les matchs, rattachés à la bonne phase, sans doublon.
(function () {
  const h = (...a) => window.UI.h(...a), U = () => window.UI, K = () => window.CalUtil;
  const st = { text: "", lots: null, err: "" };
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const key = s => { const w = norm(s).split(" ").filter(x => x.length >= 4 && !/^(BASKET|CLUB|ASSOCIATION|SPORTIVE|BASKETBALL)$/.test(x)); return (w[0] || norm(s).split(" ")[0] || "") + "|" + (/\d+\s*$/.test(norm(s)) ? norm(s).match(/(\d+)\s*$/)[1] : ""); };
  const iso = (d, t) => new Date(d + "T" + (t || "12:00") + ":00").toISOString();
  const fmt = (d, t) => new Date(iso(d, t)).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + (t ? " · " + t : " · heure à confirmer (12:00 par défaut)");

  function parse(text) {
    let j = JSON.parse(text);
    if (!Array.isArray(j)) j = j.lots || [j];
    return j.map(l => ({ team: l.team, phase: l.phase || "", matches: (l.matches || []).map(m => ({ d: m.d, t: m.t || "", opp: m.opp, home: !!m.home })) }));
  }
  async function prepare(lots) {
    const teams = await U().loadTeams(), evs = (await DB.live("events")).filter(e => e.kind === "match" && !e.deleted_at);
    for (const l of lots) {
      const cands = teams.filter(x => norm(x.team.name).includes(norm(l.team)) || norm(l.team).includes(norm(x.team.name)));
      l.cands = cands.concat(teams.filter(x => !cands.includes(x)));
      if (!l.tsId || !teams.some(x => x.ts.id === l.tsId)) l.tsId = (l.cands[0] || { ts: {} }).ts.id;
    }
    return { teams, evs };
  }
  const dupOf = (evs, tsId, m) => evs.find(e => e.team_season_id === tsId && K().dkey(e.starts_at) === m.d && key(e.opponent) === key(m.opp))
    || evs.find(e => e.team_season_id === tsId && key(e.opponent) === key(m.opp) && Math.abs(Date.parse(e.starts_at) - Date.parse(iso(m.d, m.t))) < 36 * 3600e3);

  async function run(lots, evs) {
    let made = 0, upd = 0;
    for (const l of lots) {
      const comps = await window.Comp.list(l.tsId);
      let c = comps.find(x => norm(x.name) === norm(l.phase)) || comps.find(x => l.phase && norm(x.name).startsWith(norm(l.phase).split(" ").slice(0, 2).join(" ")));
      if (!c && l.phase) c = await DB.save("competitions", { team_season_id: l.tsId, name: l.phase, kind: "championnat", status: "en_cours", position: comps.length });
      for (const m of l.matches) {
        const d = dupOf(evs, l.tsId, m), start = iso(m.d, m.t);
        if (d) { if (d.status === "joue") continue; await DB.save("events", { ...d, starts_at: start, ends_at: new Date(Date.parse(start) + 120 * 60000).toISOString(), home_away: m.home ? "domicile" : "exterieur", competition_id: c ? c.id : d.competition_id }); upd++; continue; }
        await DB.save("events", { kind: "match", team_season_id: l.tsId, competition_id: c ? c.id : null, opponent: m.opp, starts_at: start, ends_at: new Date(Date.parse(start) + 120 * 60000).toISOString(), home_away: m.home ? "domicile" : "exterieur", status: "prevu" });
        made++;
      }
    }
    return { made, upd };
  }

  async function view() {
    const rerender = () => U().setView({ name: "calImport" });
    const ta = h("textarea", { rows: 6, placeholder: "Colle ici le calendrier (texte envoyé par Claude) ou choisis le fichier ci-dessous", value: st.text }); ta.value = st.text;
    const file = h("input", { type: "file", accept: ".json,.txt,application/json" });
    file.addEventListener("change", async () => { const f = file.files[0]; if (f) { st.text = await f.text(); await go(); } });
    const go = async () => { st.text = ta.value || st.text; st.err = ""; st.lots = null; try { st.lots = parse(st.text); } catch (e) { st.err = "Ce texte n'est pas un calendrier valide."; } rerender(); };
    let body = [];
    if (st.lots) {
      const { evs } = await prepare(st.lots);
      body = [st.lots.map(l => {
        const sel = h("select", {}, l.cands.map(x => h("option", { value: x.ts.id, selected: x.ts.id === l.tsId }, x.team.name + " · " + x.season.label)));
        sel.addEventListener("change", () => { l.tsId = sel.value; rerender(); });
        return h("section", { class: "card" }, h("h3", { class: "tight" }, l.team + (l.phase ? " — " + l.phase : "")), U().field("Équipe de l'appli", sel),
          l.matches.map(m => { const d = dupOf(evs, l.tsId, m); return h("div", { class: "nmrow" }, h("b", {}, fmt(m.d, m.t)), h("span", {}, m.home ? "Nous — " + m.opp : m.opp + " — nous"), h("span", { class: "pill " + (d ? "warn" : "ok") }, d ? "Déjà là : mis à jour" : "Nouveau")); }));
      }),
        h("div", { class: "btns wrap" }, h("button", { onclick: async () => { const r = await run(st.lots, evs); st.lots = null; st.text = ""; U().toast(r.made + " match(s) ajouté(s), " + r.upd + " mis à jour."); U().setView({ name: "cal" }); } }, "Importer ces matchs"),
          h("button", { class: "ghost", onclick: () => { st.lots = null; rerender(); } }, "Annuler"))];
    }
    return [h("button", { class: "small ghost back", onclick: () => U().setView({ name: "cal" }) }, "Calendrier"), h("h2", {}, "Importer un calendrier"),
      h("p", { class: "sub" }, "Les matchs sont créés comme si tu les avais saisis, rattachés à la bonne phase. Un match déjà présent (même adversaire, même période) est mis à jour au lieu d'être doublé."),
      st.lots ? null : h("section", { class: "card" }, ta, h("div", { class: "btns wrap" }, h("button", { onclick: go }, "Lire le calendrier"), file), st.err ? h("p", { class: "sub", style: "color:#e0605a" }, st.err) : null),
      body].flat(Infinity).filter(Boolean);
  }
  Object.assign(window.Views, { calImport: view });
})();
