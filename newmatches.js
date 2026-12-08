// Nouveaux matchs trouvés sur la FFBB : comparés au calendrier de l'appli, proposés puis ajoutés seulement si tu valides.
(function () {
  const h = (...a) => window.UI.h(...a), U = () => window.UI, S = () => window.Standings, C = () => window.Comp;
  const day = iso => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(iso));
  const lbl = (iso, timed) => { const d = new Date(iso), a = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short" }).format(d);
    return a.charAt(0).toUpperCase() + a.slice(1) + (timed ? " · " + new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(d).replace(":", " h ").replace(/ h 00$/, " h") : " · heure à confirmer"); };

  // Matchs de ma poule (FFBB) qui n'existent pas encore dans l'appli pour cette phase.
  async function find(unit, team) {
    const st = await S().stored(unit), norm = S().norm, key = norm(S().meOf(unit, team));
    if (!key || !st.matches || !st.matches.length) return [];
    const evs = (await DB.live("events")).filter(e => e.kind === "match" && !e.deleted_at && C().inUnit(e, unit));
    let ign = []; try { ign = (await DB.getMeta("ffbbign_" + unit.id)) || []; } catch (x) {}
    const used = new Set(), out = [];
    const mine = st.matches.filter(m => norm(m.home).includes(key) || norm(m.away).includes(key));
    for (const m of mine) {
      const home = norm(m.home).includes(key), opp = home ? m.away : m.home, no = norm(opp);
      const cands = evs.filter(e => !used.has(e.id)).map(e => ({ e, w: S().firstWord(e.opponent) })).filter(c => c.w && no.includes(c.w) && (!m.date || !c.e.starts_at || Math.abs(new Date(m.date) - new Date(c.e.starts_at)) < 35 * 864e5))
        .sort((a, b) => (m.date && a.e.starts_at && b.e.starts_at ? Math.abs(new Date(m.date) - new Date(a.e.starts_at)) - Math.abs(new Date(m.date) - new Date(b.e.starts_at)) : 0));
      if (cands.length) { used.add(cands[0].e.id); continue; }
      const k = (m.date ? day(m.date) : "") + "|" + no;
      if (ign.includes(k)) continue;
      out.push({ m, opp: String(opp).trim(), home, k });
    }
    return out.sort((a, b) => String(a.m.date).localeCompare(String(b.m.date)));
  }

  async function add(unit, items) {
    S().mute(1); setTimeout(() => S().mute(-1), 2500);
    for (const it of items) {
      const m = it.m, d = m.timed ? m.date : new Date(day(m.date) + "T12:00:00").toISOString();
      const ev = { kind: "match", team_season_id: unit._ts ? unit._ts.id : unit.id, competition_id: unit._ts ? unit.id : null, opponent: it.opp, starts_at: d,
        ends_at: new Date(Date.parse(d) + 120 * 60000).toISOString(), home_away: it.home ? "domicile" : "exterieur", status: m.played ? "joue" : "prevu" };
      if (m.played) { ev.score_us = it.home ? m.hs : m.as; ev.score_them = it.home ? m.as : m.hs; }
      await DB.save("events", ev);
    }
  }
  async function ignore(unit, items) {
    let ign = []; try { ign = (await DB.getMeta("ffbbign_" + unit.id)) || []; } catch (x) {}
    await DB.setMeta("ffbbign_" + unit.id, [...new Set([...ign, ...items.map(i => i.k)])]);
  }

  // Liste cochable + boutons. done() est appelé après action.
  function panel(unit, items, done) {
    const boxes = items.map(it => ({ it, c: h("input", { type: "checkbox", checked: !!it.m.date, disabled: !it.m.date }) }));
    const sel = () => boxes.filter(b => b.c.checked).map(b => b.it);
    return h("div", {},
      boxes.map(({ it, c }) => h("label", { class: "nmrow" }, c,
        h("b", {}, it.m.date ? lbl(it.m.date, it.m.timed) : "Date à confirmer"),
        h("span", {}, it.home ? "Nous — " + it.opp : it.opp + " — nous"),
        h("span", { class: "pill" + (it.home ? " ok" : "") }, it.home ? "domicile" : "extérieur"),
        it.m.played ? h("span", { class: "pill warn" }, "déjà joué " + (it.home ? it.m.hs + "–" + it.m.as : it.m.as + "–" + it.m.hs)) : null)),
      h("p", { class: "sub" }, "Le lieu n'est pas toujours donné par la FFBB : tu le complètes ensuite dans la fiche du match. Rien n'est ajouté sans ton accord."),
      h("div", { class: "btns wrap" },
        h("button", { onclick: async () => { const s = sel(); if (!s.length) { U().toast("Coche au moins un match."); return; } await add(unit, s); await ignore(unit, items.filter(i => !s.includes(i))); U().toast(s.length + " match" + (s.length > 1 ? "s ajoutés" : " ajouté") + "."); done && done(); } }, Icon("plus", 18), "Ajouter les matchs cochés"),
        h("button", { class: "ghost", onclick: async () => { await ignore(unit, items); U().toast("Ces matchs ne seront plus proposés."); done && done(); } }, "Ignorer ces matchs")));
  }

  // Depuis la carte de la poule : actualise la FFBB puis propose les nouveaux matchs.
  async function search(unit, team, rerender) {
    const ok = await S().refresh(unit, team, true, true);
    const items = await find(unit, team);
    if (!items.length) { U().toast(ok ? "Aucun nouveau match sur la FFBB pour cette phase." : "La FFBB ne répond pas pour l'instant. Réessaie plus tard."); rerender && rerender(); return; }
    const m = window.Modal.open({ title: "Nouveaux matchs trouvés sur la FFBB", body: h("div", {}, h("p", { class: "sub" }, (unit.name || "Phase") + " : " + items.length + " match" + (items.length > 1 ? "s" : "") + " absent" + (items.length > 1 ? "s" : "") + " de ton calendrier."), panel(unit, items, () => { m.close(); rerender && rerender(); })) });
  }

  async function all() {
    const [units, teams] = await Promise.all([C().units(), U().loadTeams()]), out = [];
    for (const u of units) { const t = teams.find(x => x.ts.id === (u._ts ? u._ts.id : u.id)); const items = await find(u, t ? t.team : null); if (items.length) out.push({ u, t, items }); }
    return out;
  }
  async function summary() { try { const a = await all(); return a.length ? { n: a.reduce((s, x) => s + x.items.length, 0), parts: a.map(x => (x.t ? x.t.team.name : "") + " · " + (x.u.name || "Phase") + " : " + x.items.length) } : null; } catch (e) { return null; } }

  async function view() {
    const a = await all(), rerender = () => U().setView({ name: "ffbbNew" });
    return [
      h("div", { class: "row" }, h("div", {}, h("h2", {}, "Nouveaux matchs FFBB"), h("p", { class: "sub" }, a.length ? "Matchs de tes poules absents de ton calendrier." : "Aucun nouveau match pour l'instant.")),
        h("button", { class: "small", onclick: async e => { e.currentTarget.disabled = true; try { await S().refreshAll(); } finally { rerender(); } } }, Icon("refresh", 18), "Chercher maintenant")),
      a.length ? a.map(x => h("section", { class: "card" }, h("h3", { class: "tight" }, (x.t ? x.t.team.name : "Équipe") + " · " + (x.u.name || "Phase")), panel(x.u, x.items, rerender)))
        : U().empty("check", "Tout est à jour", "Les calendriers de tes poules sont déjà dans l'appli. Pour une nouvelle phase, renseigne d'abord le lien de sa poule dans la page de l'équipe.", null),
    ];
  }
  window.NewMatches = { find, search, summary };
  Object.assign(window.Views, { ffbbNew: view });
})();
