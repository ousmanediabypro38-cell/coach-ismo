// Olympic Shooting : mini-championnat de tir (Pro A / Pro B) joué le lundi.
// Contrats libres chaque semaine, tableau du coach (départ, arrivée, réussis sur tentés), points 3-2-1-0 à l'ordre d'arrivée,
// classement de la semaine (montées / descentes) et général (cumul du cycle), pourcentages de tir dans la fiche de chaque joueur.
(function () {
  const DB = window.DB, U = () => window.UI;
  const h = (...a) => U().h(...a);
  const CYCLE = 8, PTS = [3, 2, 1], WARM = 5, WRAP = 3, BUDGET = 30;
  const KINDS = ["Attraper-tirer", "Après dribble", "Sortie d'écran", "Contesté", "Drive"];
  const DEFAULTS = [
    { kind: "Attraper-tirer", dist: 3, rule: "3 d'affilée", need: 3, limit: 90, opp: false },
    { kind: "Après dribble", dist: 2, rule: "2 fois 3 de suite", need: 6, limit: 120, opp: false },
    { kind: "Sortie d'écran", dist: 3, rule: "+2 −1, jusqu'à 8", need: 4, limit: 120, opp: false },
    { kind: "Contesté", dist: 3, rule: "close-out classique, puis après écran", need: 4, limit: 120, opp: true }];
  const S = { tsId: null, tab: "semaine", sid: null, tabRank: null };
  let LIVE = null, TIMER = null;

  // ---------- utilitaires ----------
  const mmss = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
  const pctTxt = (m, a) => a ? Math.round(100 * m / a) + " %" : "—";
  const isMonday = iso => new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", weekday: "short" }).format(new Date(iso)) === "Mon";
  const dfr = k => { try { return new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" }).format(new Date(k + "T12:00:00")); } catch (e) { return k; } };
  const nextMonday = () => { const d = new Date(); d.setHours(12, 0, 0, 0); const add = (8 - d.getDay()) % 7; d.setDate(d.getDate() + add); return window.CalUtil.dkey(d.toISOString()); };
  const todayKey = () => window.CalUtil.todayKey();
  const dayIsMonday = k => new Date(k + "T12:00:00").getDay() === 1;
  const defaultDate = () => dayIsMonday(todayKey()) ? todayKey() : nextMonday();
  const nm = p => p ? p.first_name : "?";
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const estimate = cs => { const sec = cs.reduce((t, c) => t + 2 * (0.6 * (c.limit || 90) + 30), 0); return Math.round(sec / 60 + WARM + WRAP); };

  async function playersOf(tsId) {
    const [mem, pl] = await Promise.all([DB.live("memberships"), DB.live("players")]);
    const P = Object.fromEntries(pl.map(p => [p.id, p]));
    return mem.filter(m => m.team_season_id === tsId && P[m.player_id] && !P[m.player_id].guest && m.squad !== "renfort" && !window.Memorial.gone(P[m.player_id])).map(m => P[m.player_id])
      .sort((a, b) => a.first_name.localeCompare(b.first_name));
  }
  const enabledTeams = async () => (await U().loadTeams()).filter(x => x.ts.olympic_auto);
  async function sessionsOf(tsId) {
    return (await DB.live("olympic_sessions")).filter(s => s.team_season_id === tsId)
      .sort((a, b) => (a.held_on || "").localeCompare(b.held_on || "") || (a.created_at || a.updated_at_local || "").localeCompare(b.created_at || b.updated_at_local || ""));
  }
  const resultsOf = async osIds => (await DB.live("olympic_results")).filter(r => osIds.includes(r.os_id));

  // Points d'un tour : classés au temps d'arrivée, les non-arrivés valent 0.
  function pointsMap(results) {
    const grp = {};
    for (const r of results) (grp[r.os_id + "|" + r.contract_id + "|" + r.division] = grp[r.os_id + "|" + r.contract_id + "|" + r.division] || []).push(r);
    const out = {};
    for (const k in grp) {
      const ok = grp[k].filter(r => !r.dnf).sort((a, b) => a.t_s - b.t_s);
      grp[k].forEach(r => { out[r.id] = 0; });
      ok.forEach((r, i) => { out[r.id] = PTS[i] || 0; });
    }
    return out;
  }
  function weekPoints(os, results) {
    const mine = results.filter(r => r.os_id === os.id), pm = pointsMap(mine), W = {};
    mine.forEach(r => { W[r.player_id] = (W[r.player_id] || 0) + pm[r.id]; });
    return W;
  }
  function cycleTotals(list, results, cycle, upTo) {
    const T = {}, byNum = {};
    list.filter(s => s.cycle === cycle && (upTo == null || s.num <= upTo)).forEach(s => {
      const W = weekPoints(s, results); byNum[s.num] = W;
      for (const pid in W) T[pid] = (T[pid] || 0) + W[pid];
    });
    return { T, byNum };
  }
  const divOf = (s, pid) => (s.roster && s.roster[pid] && s.roster[pid].div) || "B";

  // ---------- création d'une séance Olympic ----------
  async function newSession(tsId, heldOn) {
    const list = await sessionsOf(tsId), last = list[list.length - 1];
    const players = await playersOf(tsId);
    let cycle = 1, num = 1, roster = {}, contracts;
    if (last) {
      cycle = last.cycle; num = last.num + 1;
      if (num > CYCLE) { cycle++; num = 1; }
      players.forEach(p => { const o = last.roster && last.roster[p.id]; roster[p.id] = { div: o ? (o.next_div || o.div) : "B", present: true }; });
      contracts = (last.contracts || DEFAULTS).map(c => ({ ...c, id: DB.uuid() }));
    } else {
      const half = Math.ceil(players.length / 2);
      players.forEach((p, i) => { roster[p.id] = { div: i < half ? "A" : "B", present: true }; });
      contracts = DEFAULTS.map(c => ({ ...c, id: DB.uuid() }));
    }
    const ses = (await DB.live("sessions")).find(x => x.team_season_id === tsId && window.CalUtil.dkey(x.starts_at) === heldOn);
    return DB.save("olympic_sessions", { team_season_id: tsId, session_id: ses ? ses.id : null, cycle, num, held_on: heldOn, status: "preparee", contracts, roster, cur: 0 });
  }

  // ---------- carnet : exercice automatique du lundi ----------
  async function ensureBlock(ses) {
    if (!ses || !ses.team_season_id || !ses.starts_at) return false;
    const ts = await DB.get("team_seasons", ses.team_season_id);
    if (!ts || !ts.olympic_auto || !isMonday(ses.starts_at)) return false;
    const bl = (await DB.live("session_blocks")).filter(b => b.session_id === ses.id);
    if (bl.some(b => b.olympic)) return false;
    await DB.save("session_blocks", { session_id: ses.id, position: bl.length ? bl.reduce((m, b) => Math.min(m, b.position), 0) - 1 : 0, kind: "exercice", title: "Olympic Shooting", duration_min: BUDGET,
      description: "Mini-championnat de tir Pro A / Pro B : contrats chronométrés, points à l'ordre d'arrivée. Ouvre l'onglet Olympic Shooting pour lancer la séance.", olympic: true });
    return true;
  }
  async function addToMondays(tsId) {
    const now = Date.now(); let n = 0;
    for (const s of (await DB.live("sessions")).filter(x => x.team_season_id === tsId && x.status !== "annulee" && Date.parse(x.starts_at) > now)) if (await ensureBlock(s)) n++;
    return n;
  }
  (function () {
    const orig = DB.save.bind(DB);
    DB.save = async function (name, row) {
      const isNew = name === "sessions" && !row.id;
      const r = await orig(name, row);
      if (isNew) { try { await ensureBlock(r); } catch (e) {} }
      return r;
    };
  })();
  async function openFromSession(sessionId) {
    const s = await DB.get("sessions", sessionId); if (!s) return;
    S.tsId = s.team_season_id;
    const key = window.CalUtil.dkey(s.starts_at), list = await sessionsOf(s.team_season_id);
    let os = list.find(x => x.held_on === key);
    if (!os && !list.some(x => x.status !== "terminee")) os = await newSession(s.team_season_id, key);
    else if (os && !os.session_id) { os.session_id = s.id; await DB.save("olympic_sessions", os); }
    U().setView({ name: "olympic" });
  }

  // ---------- fenêtre : modifier un contrat ----------
  function contractModal(os, c, done) {
    const isNew = !c; c = c ? { ...c } : { id: DB.uuid(), kind: KINDS[0], dist: 3, rule: "3 d'affilée", need: 3, limit: 90, opp: false };
    const known = KINDS.includes(c.kind);
    const sel = h("select", {}, KINDS.map(k => h("option", { value: k, selected: c.kind === k }, k)), h("option", { value: "__autre", selected: !known }, "Autre…"));
    const other = h("input", { placeholder: "Nom du tir", value: known ? "" : c.kind });
    const dist = h("select", {}, h("option", { value: 2, selected: c.dist === 2 }, "2 points"), h("option", { value: 3, selected: c.dist === 3 }, "3 points"));
    const rule = h("input", { value: c.rule || "", placeholder: "ex. 3 d'affilée, +2 −1 jusqu'à 8…" });
    const need = h("input", { type: "number", min: 1, value: c.need || 3 }), limit = h("input", { type: "number", min: 20, step: 10, value: c.limit || 90 });
    const opp = h("input", { type: "checkbox", id: "oppc" }); opp.checked = !!c.opp;
    window.Modal.open({ title: isNew ? "Nouveau contrat" : "Modifier le contrat",
      body: h("div", {}, U().field("Type de tir", sel), h("div", {}, U().field("Si autre, nom du tir", other)), h("div", { class: "two" }, U().field("Distance", dist), U().field("Temps limite (secondes)", limit)),
        U().field("Règle du contrat", rule), U().field("Paniers réussis minimum pour valider", need),
        h("label", { class: "check", for: "oppc" }, opp, "Avec opposition (close-out) : compte dans « avec opposition »")),
      actions: [{ label: "Annuler", close: true }, { label: "Enregistrer", primary: true, close: false, onclick: async api => {
        const kind = sel.value === "__autre" ? other.value.trim() : sel.value;
        if (!kind) { other.focus(); return false; }
        const nc = { id: c.id, kind, dist: +dist.value, rule: rule.value.trim(), need: Math.max(1, +need.value || 1), limit: Math.max(20, +limit.value || 90), opp: opp.checked || kind === "Contesté" };
        const cs = (os.contracts || []).slice(); const i = cs.findIndex(x => x.id === c.id); if (i >= 0) cs[i] = nc; else cs.push(nc);
        os.contracts = cs; await DB.save("olympic_sessions", os); api.close(); done(); } }] });
  }

  // ---------- page principale ----------
  async function view() {
    const rerender = () => U().setView({ name: "olympic" });
    const all = await U().loadTeams(), on = all.filter(x => x.ts.olympic_auto);
    const head = h("h2", {}, "Olympic Shooting");
    if (!on.length) {
      const guess = all.find(x => /dm3/i.test(x.team.name)) || all[0];
      const sel = h("select", {}, all.map(x => h("option", { value: x.ts.id, selected: guess && x.ts.id === guess.ts.id }, x.team.name + " · " + x.season.label)));
      return [head, h("section", { class: "card" },
        h("p", {}, "Mini-championnat de tir : une Pro A et une Pro B, des contrats chronométrés chaque semaine, des points et des montées / descentes. Les pourcentages de tir arrivent dans la fiche de chaque joueur."),
        U().field("Pour quelle équipe ?", sel),
        h("p", { class: "sub" }, "Le lundi, « Olympic Shooting · 30 min » s'ajoutera tout seul en premier exercice des séances de cette équipe."),
        h("button", { onclick: async () => { const x = all.find(t => t.ts.id === sel.value); if (!x) return; x.ts.olympic_auto = true; await DB.save("team_seasons", x.ts); S.tsId = x.ts.id; const n = await addToMondays(x.ts.id); U().toast("Olympic Shooting activé" + (n ? " et ajouté à " + n + " lundi(s) déjà prévus." : ".")); rerender(); } }, "Activer"))];
    }
    if (!S.tsId || !on.some(x => x.ts.id === S.tsId)) S.tsId = on[0].ts.id;
    const info = on.find(x => x.ts.id === S.tsId), tsId = S.tsId;
    const list = await sessionsOf(tsId), cur = list.find(s => s.status !== "terminee"), done = list.filter(s => s.status === "terminee");
    const results = await resultsOf(list.map(s => s.id)), PM = Object.fromEntries((await DB.live("players")).map(p => [p.id, p]));
    const lastCycle = list.length ? list[list.length - 1].cycle : 1;
    const picker = on.length > 1 ? h("select", { onchange: e => { S.tsId = e.target.value; rerender(); } }, on.map(x => h("option", { value: x.ts.id, selected: x.ts.id === tsId }, x.team.name))) : null;
    const blocks = [];
    blocks.push(h("div", { class: "row" }, h("div", {}, h("span", { class: "pill" }, info.team.name), h("div", { class: "sub" }, cur ? "Séance " + cur.num + " sur " + CYCLE + " · cycle " + cur.cycle : done.length ? "Prochaine séance : " + (done[done.length - 1].num >= CYCLE ? "nouveau cycle" : "n° " + (done[done.length - 1].num + 1)) : "Première séance")),
      h("div", { class: "btns" }, picker, h("button", { class: "ghost small", onclick: () => U().setView({ name: "olympicRank" }) }, "Classements"), h("button", { class: "ghost small", onclick: () => settings(info, rerender) }, "Réglages"))));
    const liveOs = LIVE && list.find(s => s.id === LIVE.osId && s.status === "en_cours");
    if (cur && cur.status === "en_cours" && liveOs) blocks.push(h("section", { class: "card" }, h("strong", {}, "Séance en cours"), h("p", { class: "sub" }, "Contrat " + (LIVE.ci + 1) + " sur " + cur.contracts.length + " · Pro " + LIVE.div), h("button", { onclick: () => U().setView({ name: "olympicLive" }) }, "Reprendre la séance")));
    else if (cur && cur.status === "en_cours") blocks.push(h("section", { class: "card" }, h("strong", {}, "Séance en cours"), h("p", { class: "sub" }, "Elle reprend au contrat " + ((cur.cur || 0) + 1) + "."), h("button", { onclick: () => startLive(cur, cur.cur || 0, "A") }, "Reprendre la séance")));
    if (!cur) {
      const date = h("input", { type: "date", value: defaultDate() });
      blocks.push(h("section", { class: "card" }, h("h3", { class: "tight" }, done.length && done[done.length - 1].num >= CYCLE ? "Nouveau cycle" : "Préparer la séance suivante"),
        U().field("Date", date), h("button", { onclick: async () => { if (!date.value) return; await newSession(tsId, date.value); rerender(); } }, "Créer la séance")));
    } else if (cur.status === "preparee") {
      const cs = cur.contracts || [], est = estimate(cs);
      blocks.push(h("section", { class: "card" }, h("h3", { class: "tight" }, "Contrats · " + dfr(cur.held_on)),
        cs.map((c, i) => h("div", { class: "row tight olrow" }, h("strong", { style: "min-width:140px" }, c.kind), h("span", { class: "pill " + (c.dist === 3 ? "ok" : "warn") }, c.dist + " pts"), h("span", { class: "sub", style: "flex:1" }, c.rule || ""), h("span", { class: "sub" }, c.limit + " s"),
          h("div", { class: "btns" },
            i > 0 ? h("button", { class: "ghost icononly small", "aria-label": "Monter", onclick: async () => { [cs[i - 1], cs[i]] = [cs[i], cs[i - 1]]; cur.contracts = cs; await DB.save("olympic_sessions", cur); rerender(); } }, Icon("up", 14)) : null,
            h("button", { class: "ghost icononly small", "aria-label": "Modifier", onclick: () => contractModal(cur, c, rerender) }, Icon("edit", 14)),
            h("button", { class: "ghost icononly small danger", "aria-label": "Supprimer", onclick: async () => { cur.contracts = cs.filter(x => x.id !== c.id); await DB.save("olympic_sessions", cur); rerender(); } }, Icon("trash", 14))))),
        cs.length ? null : h("p", { class: "sub" }, "Aucun contrat. Ajoute-en un."),
        h("div", { class: "btns wrap" }, h("button", { class: "small ghost", onclick: () => contractModal(cur, null, rerender) }, Icon("plus", 16), "Ajouter un contrat")),
        h("p", { class: "sub", style: est > BUDGET ? "color:var(--amber)" : "" }, "Temps estimé : environ " + est + " min avec " + WARM + " min d'échauffement et " + WRAP + " min de bilan" + (est > BUDGET ? " — au-delà des " + BUDGET + " min prévues." : "."))));
      const ros = await playersOf(tsId), R = cur.roster || {};
      ros.forEach(p => { if (!R[p.id]) R[p.id] = { div: "B", present: true }; });
      const setR = async (pid, patch) => { R[pid] = { ...R[pid], ...patch }; cur.roster = R; await DB.save("olympic_sessions", cur); rerender(); };
      const nPres = ros.filter(p => R[p.id].present).length;
      blocks.push(h("section", { class: "card" }, h("h3", { class: "tight" }, "Joueurs · " + nPres + " présent(s) sur " + ros.length),
        ["A", "B"].map(dv => h("div", {}, h("div", { class: "sub strong", style: "margin-top:8px" }, "Pro " + dv), ros.filter(p => R[p.id].div === dv).map(p => h("div", { class: "att-row" },
          h("div", { class: "att-name" }, h("span", {}, nm(p))),
          h("div", { class: "btns" }, h("button", { class: "small " + (R[p.id].present ? "" : "ghost"), onclick: () => setR(p.id, { present: !R[p.id].present }) }, R[p.id].present ? "Présent" : "Absent"),
            h("button", { class: "small ghost", onclick: () => setR(p.id, { div: dv === "A" ? "B" : "A" }) }, "Passer en Pro " + (dv === "A" ? "B" : "A"))))))),
        h("p", { class: "sub" }, "Les divisions se mettent à jour toutes seules après chaque séance (1 monte, 1 descend). Tu peux les changer ici.")));
      blocks.push(h("div", { class: "btns wrap" },
        h("button", { onclick: async () => { if (nPres < 2) { U().toast("Il faut au moins 2 joueurs présents."); return; } if (!cs.length) { U().toast("Ajoute au moins un contrat."); return; } await startLive(cur, 0, "A"); } }, "Lancer la séance"),
        h("button", { class: "ghost danger", onclick: async () => { if (!confirm("Supprimer cette séance Olympic Shooting ?")) return; await DB.remove("olympic_sessions", cur); rerender(); } }, "Supprimer la séance")));
    }
    // leaders du cycle
    if (list.length) {
      const refS = done.length ? done[done.length - 1] : list[list.length - 1], { T } = cycleTotals(list, results, lastCycle);
      const top = dv => Object.keys(refS.roster || {}).filter(pid => PM[pid] && ((refS.roster[pid].next_div || refS.roster[pid].div) === dv)).sort((a, b) => (T[b] || 0) - (T[a] || 0)).slice(0, 3);
      blocks.push(h("div", { class: "two" }, ["A", "B"].map(dv => h("section", { class: "card" }, h("h3", { class: "tight" }, "Pro " + dv + " · au général"),
        top(dv).map((pid, i) => h("div", { class: "row tight" }, h("span", { style: "flex:1" }, (i + 1) + ". " + nm(PM[pid])), h("strong", { class: "num" }, String(T[pid] || 0))))))));
    }
    if (done.length) blocks.push(h("h3", {}, "Séances terminées"), done.slice().reverse().map(s => h("div", { class: "item olrow", onclick: () => U().setView({ name: "olympicSession", id: s.id }), style: "cursor:pointer" },
      h("div", { style: "flex:1" }, h("strong", {}, "Séance " + s.num + " · cycle " + s.cycle), h("div", { class: "sub" }, dfr(s.held_on))), h("span", { class: "sub" }, "Voir"))));
    return [head, blocks].flat(Infinity);
  }

  function settings(info, rerender) {
    const ts = info.ts;
    window.Modal.open({ title: "Réglages Olympic Shooting", body: h("div", {},
      h("p", {}, "Équipe : " + info.team.name), h("p", { class: "sub" }, "Le lundi, l'exercice « Olympic Shooting · 30 min » s'ajoute automatiquement en premier dans les nouvelles séances de cette équipe. Tu peux le retirer d'une séance avec le bouton « Retirer »."),
      h("div", { class: "btns wrap" }, h("button", { class: "ghost", onclick: async () => { const n = await addToMondays(ts.id); U().toast(n ? "Ajouté à " + n + " lundi(s) à venir." : "Rien à ajouter : tous les lundis à venir l'ont déjà."); } }, "Ajouter aux lundis à venir"))),
      actions: [{ label: "Désactiver pour cette équipe", close: true, onclick: async () => { if (!confirm("Désactiver Olympic Shooting pour cette équipe ? Les données restent.")) return false; ts.olympic_auto = false; await DB.save("team_seasons", ts); rerender(); } }, { label: "Fermer", primary: true, close: true }] });
  }

  // ---------- séance en direct ----------
  const persist = () => { try { DB.setMeta("olympic_live", LIVE ? JSON.stringify(LIVE) : null); } catch (e) {} };
  DB.getMeta("olympic_live").then(v => { if (v && !LIVE) { try { LIVE = JSON.parse(v); if (LIVE && LIVE.phase === "run") tick(true); } catch (e) { LIVE = null; } } }).catch(() => {});
  const elapsed = () => LIVE && LIVE.startTs ? (Date.now() - LIVE.startTs) / 1000 : 0;
  function tick(start) {
    clearInterval(TIMER);
    TIMER = setInterval(async () => {
      if (!LIVE || LIVE.phase !== "run") { clearInterval(TIMER); return; }
      const el = elapsed(), c = LIVE.limit, node = document.getElementById("olch");
      if (node) node.textContent = mmss(el);
      let changed = false;
      if (el >= c) { LIVE.rows.forEach(r => { if (r.st === "run") { r.st = "dnf"; r.t = c; changed = true; } }); }
      if (changed) { finishRoundIfDone(); persist(); if (U().current().name === "olympicLive") U().setView({ name: "olympicLive" }); }
    }, 250);
  }
  function finishRoundIfDone() { if (LIVE && LIVE.phase === "run" && LIVE.rows.every(r => r.st !== "run" && r.st !== "wait")) { LIVE.phase = "done"; clearInterval(TIMER); } }
  async function buildRound(os, ci, div) {
    const c = os.contracts[ci], R = os.roster || {}, PM = Object.fromEntries((await DB.live("players")).map(p => [p.id, p]));
    const sh = Object.keys(R).filter(pid => PM[pid] && R[pid].present && R[pid].div === div), rb = shuffle(Object.keys(R).filter(pid => PM[pid] && R[pid].present && R[pid].div !== div));
    LIVE = { osId: os.id, ci, div, cid: c.id, limit: c.limit, phase: "idle", startTs: 0, rows: sh.map((pid, i) => ({ pid, rb: rb.length ? rb[i % rb.length] : null, st: "wait", t: 0, m: "", a: "" })) };
    persist();
  }
  async function startLive(os, ci, div) {
    if (os.status !== "en_cours") { os.status = "en_cours"; }
    os.cur = ci; await DB.save("olympic_sessions", os);
    await buildRound(os, ci, div); U().setView({ name: "olympicLive" });
  }
  function validationError(c) {
    const bad = [];
    LIVE.rows.forEach(r => {
      const m = r.m === "" ? null : +r.m, a = r.a === "" ? null : +r.a;
      if (r.st === "done") { if (m == null || a == null) bad.push("Entre « réussis sur tentés » pour tous."); else if (m < c.need) bad.push("Il faut au moins " + c.need + " paniers réussis pour valider le contrat (sinon, « temps dépassé »)."); else if (a < m) bad.push("Les tentés ne peuvent pas être moins nombreux que les réussis."); }
      else if (r.st === "dnf" && (m != null || a != null) && (m == null || a == null || a < m)) bad.push("Pour « temps dépassé », entre les deux chiffres ou aucun.");
    });
    return bad.length ? [...new Set(bad)][0] : null;
  }
  async function validateRound(os) {
    const c = os.contracts[LIVE.ci];
    const old = (await DB.live("olympic_results")).filter(r => r.os_id === os.id && r.contract_id === c.id && r.division === LIVE.div);
    for (const r of old) await DB.remove("olympic_results", r);
    for (const r of LIVE.rows) await DB.save("olympic_results", { os_id: os.id, contract_id: c.id, player_id: r.pid, rebounder_id: r.rb, division: LIVE.div, t_s: r.st === "done" ? r.t : null, made: r.m === "" ? 0 : +r.m, att: r.a === "" ? 0 : +r.a, dnf: r.st !== "done", kind: c.kind, dist: c.dist, opp: !!c.opp });
    clearInterval(TIMER);
    const last = LIVE.ci >= os.contracts.length - 1;
    if (LIVE.div === "A") { await buildRound(os, LIVE.ci, "B"); U().setView({ name: "olympicLive" }); }
    else if (!last) { os.cur = LIVE.ci + 1; await DB.save("olympic_sessions", os); await buildRound(os, LIVE.ci + 1, "A"); U().setView({ name: "olympicLive" }); }
    else { await finishSession(os); }
  }
  async function finishSession(os) {
    const list = await sessionsOf(os.team_season_id), results = await resultsOf(list.map(s => s.id));
    const W = weekPoints(os, results), { T } = cycleTotals(list, results, os.cycle, os.num), R = os.roster || {};
    const ids = Object.keys(R), moves = ids.filter(p => R[p].div === "A").length > 5 ? 2 : 1;
    const key = pid => [W[pid] || 0, T[pid] || 0];
    const cmp = (a, b) => key(b)[0] - key(a)[0] || key(b)[1] - key(a)[1];
    const A = ids.filter(p => R[p].div === "A").sort(cmp), B = ids.filter(p => R[p].div === "B").sort(cmp);
    ids.forEach(p => { delete R[p].next_div; });
    if (A.length && B.length) { const n = Math.min(moves, A.length, B.length); A.slice(-n).forEach(p => { R[p].next_div = "B"; }); B.slice(0, n).forEach(p => { R[p].next_div = "A"; }); }
    os.roster = R; os.status = "terminee"; await DB.save("olympic_sessions", os);
    LIVE = null; persist(); clearInterval(TIMER);
    S.sid = os.id; S.tab = "semaine"; U().toast("Séance terminée. Les classements sont à jour."); U().setView({ name: "olympicRank" });
  }

  async function liveView() {
    if (!LIVE) { U().setView({ name: "olympic" }); return []; }
    const os = await DB.get("olympic_sessions", LIVE.osId);
    if (!os || os.deleted_at) { LIVE = null; persist(); U().setView({ name: "olympic" }); return []; }
    const c = os.contracts[LIVE.ci], PM = Object.fromEntries((await DB.live("players")).map(p => [p.id, p]));
    const rerender = () => U().setView({ name: "olympicLive" });
    const list = await sessionsOf(os.team_season_id), saved = await resultsOf(list.map(s => s.id));
    const run = LIVE.phase === "run", idle = LIVE.phase === "idle", doneAll = LIVE.phase === "done";
    const el = elapsed();
    const msg = h("p", { class: "sub", "aria-live": "polite", id: "olmsg" }, idle ? "Choisis les paires si besoin, puis Départ." : run ? "Touche « Arrivé » à chaque retour au rond central." : "Tout le monde est arrivé. Note les scores puis valide.");
    // points provisoires d'après les arrivées de ce tour
    const doneRows = LIVE.rows.filter(r => r.st === "done").sort((a, b) => a.t - b.t), prov = {}; doneRows.forEach((r, i) => { prov[r.pid] = PTS[i] || 0; });
    const rbSel = r => { const pool = Object.keys(os.roster).filter(pid => PM[pid] && os.roster[pid].present && os.roster[pid].div !== LIVE.div);
      return h("select", { style: "min-width:96px", "aria-label": "Rebondeur de " + nm(PM[r.pid]), onchange: e => { r.rb = e.target.value || null; persist(); } }, h("option", { value: "" }, "—"), pool.map(pid => h("option", { value: pid, selected: r.rb === pid }, nm(PM[pid])))); };
    const mkIn = (r, k) => { const i = h("input", { type: "number", min: 0, class: "olin", value: r[k], "aria-label": (k === "m" ? "Réussis de " : "Tentés de ") + nm(PM[r.pid]), style: "width:64px;text-align:center" });
      i.addEventListener("input", () => { r[k] = i.value; persist(); const p = document.getElementById("olp" + r.pid); if (p) p.textContent = pctTxt(+r.m, +r.a); const m = document.getElementById("olmsg"); if (m) m.textContent = ""; }); return i; };
    const trs = LIVE.rows.map(r => h("tr", {},
      h("td", {}, h("strong", {}, nm(PM[r.pid]))),
      h("td", {}, idle ? rbSel(r) : nm(PM[r.rb])),
      h("td", {}, r.st === "run" ? h("button", { class: "olarr", onclick: () => { r.t = Math.round(elapsed() * 10) / 10; r.st = "done"; finishRoundIfDone(); persist(); rerender(); } }, "Arrivé")
        : r.st === "done" ? h("span", {}, mmss(r.t), " ", h("span", { class: "pill ok" }, (doneRows.indexOf(r) + 1) + (doneRows.indexOf(r) === 0 ? "er" : "e")), " ", LIVE.phase === "run" ? h("button", { class: "ghost small", "aria-label": "Annuler l'arrivée", onclick: () => { r.st = "run"; r.t = 0; LIVE.phase = "run"; persist(); rerender(); } }, "↺") : null)
        : r.st === "dnf" ? h("span", { class: "sub" }, "temps dépassé") : h("span", { class: "sub" }, "prête")),
      h("td", {}, r.st === "done" || r.st === "dnf" ? h("span", {}, mkIn(r, "m"), " sur ", mkIn(r, "a")) : h("span", { class: "sub" }, "—")),
      h("td", { class: "r", id: "olp" + r.pid }, r.st === "done" || r.st === "dnf" ? pctTxt(+r.m, +r.a) : ""),
      h("td", { class: "r" }, h("strong", { class: "num", style: "color:var(--green-hi);font-size:1.3rem" }, r.st === "done" ? String(prov[r.pid] || 0) : r.st === "dnf" ? "0" : ""))));
    const last = LIVE.ci >= os.contracts.length - 1, nextLabel = LIVE.div === "A" ? "Passer à la Pro B" : last ? "Terminer la séance" : "Contrat suivant";
    const { T } = cycleTotals(list, saved, os.cycle, os.num), Wk = weekPoints(os, saved);
    const board = dv => h("section", { class: "card" }, h("h3", { class: "tight" }, "Pro " + dv + " · cette séance"), Object.keys(os.roster).filter(pid => PM[pid] && os.roster[pid].div === dv).sort((a, b) => (Wk[b] || 0) - (Wk[a] || 0)).map(pid => h("div", { class: "row tight" }, h("span", { style: "flex:1" }, nm(PM[pid]) + (os.roster[pid].present ? "" : " (absent)")), h("strong", { class: "num" }, String(Wk[pid] || 0)))));
    return [
      h("button", { class: "small ghost back", onclick: () => U().setView({ name: "olympic" }) }, Icon("chevL", 18), "Olympic Shooting"),
      h("div", { class: "row" }, h("div", {}, h("span", { class: "pill" }, "Contrat " + (LIVE.ci + 1) + " sur " + os.contracts.length + " · Pro " + LIVE.div + " au tir"), h("h2", { style: "margin:6px 0 0" }, c.kind + " · " + c.dist + " pts"), h("div", { class: "sub" }, (c.rule || "") + " · limite " + c.limit + " s · minimum " + c.need + " paniers")),
        h("div", { style: "text-align:right" }, h("div", { id: "olch", class: "num", style: "font-size:3rem;line-height:1" }, mmss(run ? el : doneAll ? LIVE.rows.reduce((m, r) => Math.max(m, r.t), 0) : 0)), h("div", { class: "sub" }, run ? "chrono en cours" : idle ? "prêt" : "chrono arrêté"))),
      h("section", { class: "card" }, h("table", { class: "oltab" }, h("thead", {}, h("tr", {}, ["Tireur", "Rebondeur", "Arrivée", "Réussis / tentés", "%", "Pts"].map((t, i) => h("th", { class: i > 3 ? "r" : "" }, t)))), h("tbody", {}, trs)),
        msg,
        h("div", { class: "btns wrap" },
          idle ? [h("button", { onclick: () => { LIVE.phase = "run"; LIVE.startTs = Date.now(); LIVE.rows.forEach(r => { r.st = "run"; }); persist(); tick(); rerender(); } }, "Départ"),
            h("button", { class: "ghost", onclick: async () => { await buildRound(os, LIVE.ci, LIVE.div); rerender(); } }, "Changer les paires")] : null,
          doneAll ? h("button", { onclick: async () => { const e = validationError(c); if (e) { document.getElementById("olmsg").textContent = e; U().toast(e); return; } await validateRound(os); } }, nextLabel) : null,
          run ? h("button", { class: "ghost", onclick: () => { clearInterval(TIMER); LIVE.phase = "idle"; LIVE.rows.forEach(r => { r.st = "wait"; r.t = 0; }); persist(); rerender(); } }, "Annuler le départ") : null)),
      h("div", { class: "two" }, board("A"), board("B"))];
  }

  // ---------- classements ----------
  async function rankView(v) {
    const rerender = () => U().setView({ name: "olympicRank" });
    const on = await enabledTeams();
    if (!on.length) { U().setView({ name: "olympic" }); return []; }
    const tsId = S.tsId && on.some(x => x.ts.id === S.tsId) ? S.tsId : on[0].ts.id;
    const list = await sessionsOf(tsId), results = await resultsOf(list.map(s => s.id)), PM = Object.fromEntries((await DB.live("players")).map(p => [p.id, p]));
    const doneL = list.filter(s => s.status === "terminee");
    const back = h("button", { class: "small ghost back", onclick: () => U().setView({ name: "olympic" }) }, Icon("chevL", 18), "Olympic Shooting");
    const tabs = h("div", { class: "chips filter" }, [["semaine", "Semaine"], ["general", "Général"], ["types", "Par type de tir"]].map(([k, l]) => h("button", { class: "chip" + (S.tab === k ? " on" : ""), onclick: () => { S.tab = k; rerender(); } }, l)));
    if (!list.length) return [back, h("h2", {}, "Classements"), h("p", { class: "sub" }, "Pas encore de séance. Les classements apparaissent après la première.")];
    const pick = doneL.length ? (doneL.find(s => s.id === S.sid) || doneL[doneL.length - 1]) : list[list.length - 1];
    let body = [];
    if (S.tab === "semaine") {
      const sel = h("select", { onchange: e => { S.sid = e.target.value; rerender(); } }, list.map(s => h("option", { value: s.id, selected: s.id === pick.id }, "Séance " + s.num + " · cycle " + s.cycle + " · " + (s.held_on || ""))));
      const W = weekPoints(pick, results), { T } = cycleTotals(list, results, pick.cycle, pick.num), R = pick.roster || {};
      const box = dv => { const ids = Object.keys(R).filter(pid => PM[pid] && R[pid].div === dv).sort((a, b) => (W[b] || 0) - (W[a] || 0) || (T[b] || 0) - (T[a] || 0));
        return h("section", { class: "card" }, h("h3", { class: "tight" }, "Pro " + dv + " · cette séance"), ids.map((pid, i) => h("div", { class: "row tight" }, h("span", { style: "flex:1" }, (i + 1) + ". " + nm(PM[pid]), " ",
          !R[pid].present ? h("span", { class: "pill warn" }, "absent") : null, " ", pick.status === "terminee" && R[pid].next_div && R[pid].next_div !== dv ? h("span", { class: "pill " + (dv === "A" ? "bad" : "ok") }, dv === "A" ? "descend" : "monte") : null),
          h("strong", { class: "num", style: "font-size:1.3rem;color:var(--green-hi)" }, String(W[pid] || 0))))); };
      body = [U().field("Séance", sel), h("div", { class: "two" }, box("A"), box("B")), h("p", { class: "sub" }, "Les points de la séance servent aux montées et descentes. Le dernier de la Pro A descend et le premier de la Pro B monte" + (Object.keys(R).filter(p => R[p].div === "A").length > 5 ? " (2 chacun à partir de 6 joueurs en Pro A)." : "."))];
    } else if (S.tab === "general") {
      const ref = list[list.length - 1], cyc = ref.cycle, inC = list.filter(s => s.cycle === cyc), { T, byNum } = cycleTotals(list, results, cyc);
      const ids = Object.keys(ref.roster || {}).filter(pid => PM[pid]).sort((a, b) => (T[b] || 0) - (T[a] || 0));
      const nums = inC.map(s => s.num);
      body = [h("p", { class: "sub" }, "Cycle " + cyc + " · " + inC.filter(s => s.status === "terminee").length + " séance(s) terminée(s) sur " + CYCLE),
        h("section", { class: "card" }, h("table", { class: "oltab" }, h("thead", {}, h("tr", {}, h("th", {}, "Joueur"), h("th", {}, "Div."), nums.map(n => h("th", { class: "r" }, "S" + n)), h("th", { class: "r" }, "Total"))),
          h("tbody", {}, ids.map((pid, i) => h("tr", {}, h("td", {}, (i + 1) + ". " + nm(PM[pid])), h("td", {}, (ref.status === "terminee" && ref.roster[pid].next_div) || ref.roster[pid].div), nums.map(n => h("td", { class: "r" }, byNum[n] && byNum[n][pid] != null ? String(byNum[n][pid]) : "–")), h("td", { class: "r" }, h("strong", { class: "num", style: "color:var(--green-hi)" }, String(T[pid] || 0)))))))) ];
      if (ref.num >= CYCLE && ref.status === "terminee") {
        const champ = dv => Object.keys(ref.roster).filter(pid => PM[pid] && ref.roster[pid].div === dv).sort((a, b) => (T[b] || 0) - (T[a] || 0))[0];
        body.push(h("section", { class: "card", style: "border-color:var(--green)" }, h("h3", { class: "tight" }, "Cycle terminé"), h("p", {}, "Champion Pro A : " + (champ("A") ? nm(PM[champ("A")]) + " (" + (T[champ("A")] || 0) + " pts)" : "—")), h("p", {}, "Champion Pro B : " + (champ("B") ? nm(PM[champ("B")]) + " (" + (T[champ("B")] || 0) + " pts)" : "—"))));
      }
    } else {
      const kinds = [...new Set(results.map(r => r.kind))];
      const agg = (pid, kind) => results.filter(r => r.player_id === pid && r.kind === kind).reduce((o, r) => ({ m: o.m + r.made, a: o.a + r.att }), { m: 0, a: 0 });
      const pids = [...new Set(results.map(r => r.player_id))].filter(p => PM[p]);
      body = kinds.length ? kinds.map(k => { const rows = pids.map(pid => ({ pid, ...agg(pid, k) })).filter(x => x.a >= 8).sort((a, b) => b.m / b.a - a.m / a.a);
        return h("section", { class: "card" }, h("h3", { class: "tight" }, k), rows.length ? rows.map((x, i) => h("div", { class: "row tight" }, h("span", { style: "flex:1" }, (i + 1) + ". " + nm(PM[x.pid])), h("span", { class: "sub" }, x.m + "/" + x.a), h("strong", { class: "num", style: "color:var(--green-hi)" }, pctTxt(x.m, x.a)))) : h("p", { class: "sub" }, "Pas encore assez de tirs (8 minimum par joueur)."))}) : [h("p", { class: "sub" }, "Aucun tir enregistré pour l'instant.")];
    }
    return [back, h("h2", {}, "Classements"), tabs, body].flat(Infinity);
  }

  // ---------- détail et correction d'une séance terminée ----------
  async function sessionView(v) {
    const os = await DB.get("olympic_sessions", v.id);
    if (!os || os.deleted_at) { U().setView({ name: "olympic" }); return []; }
    const rerender = () => U().setView({ name: "olympicSession", id: os.id });
    const PM = Object.fromEntries((await DB.live("players")).map(p => [p.id, p])), list = await sessionsOf(os.team_season_id), all = await resultsOf(list.map(s => s.id));
    const mine = all.filter(r => r.os_id === os.id), pm = pointsMap(mine);
    const edit = r => {
      const t = h("input", { value: r.dnf ? "" : mmss(r.t_s), placeholder: "mm:ss" }), m = h("input", { type: "number", min: 0, value: r.made }), a = h("input", { type: "number", min: 0, value: r.att }), dnf = h("input", { type: "checkbox", id: "ldnf" }); dnf.checked = r.dnf;
      window.Modal.open({ title: "Corriger · " + nm(PM[r.player_id]) + " · " + r.kind, body: h("div", {}, U().field("Temps d'arrivée", t), h("div", { class: "two" }, U().field("Réussis", m), U().field("Tentés", a)), h("label", { class: "check", for: "ldnf" }, dnf, "Temps dépassé (0 point)")),
        actions: [{ label: "Annuler", close: true }, { label: "Enregistrer", primary: true, close: true, onclick: async () => {
          const mt = /^(\d{1,2}):(\d{2})$/.exec(t.value.trim()); const cur = await DB.get("olympic_results", r.id);
          cur.dnf = dnf.checked || !mt; cur.t_s = cur.dnf ? null : (+mt[1] * 60 + +mt[2]); cur.made = Math.max(0, +m.value || 0); cur.att = Math.max(cur.made, +a.value || 0);
          await DB.save("olympic_results", cur); rerender(); } }] });
    };
    const byC = (os.contracts || []).map(c => h("section", { class: "card" }, h("h3", { class: "tight" }, c.kind + " · " + c.dist + " pts"), h("p", { class: "sub" }, c.rule || ""),
      ["A", "B"].map(dv => h("div", {}, h("div", { class: "sub strong", style: "margin-top:8px" }, "Pro " + dv), mine.filter(r => r.contract_id === c.id && r.division === dv).sort((a, b) => (pm[b.id] - pm[a.id]) || ((a.t_s || 999) - (b.t_s || 999))).map(r => h("div", { class: "row tight" },
        h("span", { style: "flex:1" }, nm(PM[r.player_id]) + (r.rebounder_id ? " (" + nm(PM[r.rebounder_id]) + ")" : "")), h("span", { class: "sub" }, r.dnf ? "temps dépassé" : mmss(r.t_s)), h("span", { class: "sub" }, r.made + "/" + r.att + " · " + pctTxt(r.made, r.att)),
        h("strong", { class: "num", style: "min-width:24px;text-align:right;color:var(--green-hi)" }, String(pm[r.id] || 0)), h("button", { class: "ghost small", onclick: () => edit(r) }, "Corriger")))))));
    return [h("button", { class: "small ghost back", onclick: () => U().setView({ name: "olympic" }) }, Icon("chevL", 18), "Olympic Shooting"), h("h2", {}, "Séance " + os.num + " · cycle " + os.cycle), h("p", { class: "sub" }, dfr(os.held_on)), byC].flat(Infinity);
  }

  // ---------- fiche du joueur ----------
  async function playerStats(pid, tsId) {
    const list = (await DB.live("olympic_sessions")).filter(s => !tsId || s.team_season_id === tsId);
    if (!list.length) return null;
    const results = (await resultsOf(list.map(s => s.id))).filter(r => r.player_id === pid);
    if (!results.length) return null;
    const kinds = [...new Set(results.map(r => r.kind))], cell = (k, d) => results.filter(r => r.kind === k && r.dist === d).reduce((o, r) => ({ m: o.m + r.made, a: o.a + r.att }), { m: 0, a: 0 });
    const tot = f => results.filter(f).reduce((o, r) => ({ m: o.m + r.made, a: o.a + r.att }), { m: 0, a: 0 });
    const ordered = list.slice().sort((a, b) => (a.held_on || "").localeCompare(b.held_on || ""));
    const ref = ordered[ordered.length - 1], { T } = cycleTotals(ordered, await resultsOf(ordered.map(s => s.id)), ref.cycle);
    const ids = Object.keys(ref.roster || {}).sort((a, b) => (T[b] || 0) - (T[a] || 0));
    const weeks = ordered.filter(s => s.status === "terminee" && s.roster && s.roster[pid]).slice(-6).map(s => weekPoints(s, results)[pid] || 0);
    return { kinds, cell, free: tot(r => !r.opp), opp: tot(r => r.opp), div: (ref.roster[pid] && (ref.roster[pid].next_div || ref.roster[pid].div)) || null, total: T[pid] || 0, rank: ids.indexOf(pid) + 1, n: ids.length, weeks };
  }
  const cellTxt = c => c.a ? Math.round(100 * c.m / c.a) + " % (" + c.m + "/" + c.a + ")" : "—";
  async function playerNodes(pid, tsId) {
    const d = await playerStats(pid, tsId); if (!d) return [];
    return [h("section", { class: "card", style: "margin-top:14px" },
      h("div", { class: "row" }, h("h3", { class: "tight" }, "Tir · Olympic Shooting"), h("span", { class: "pill ok" }, (d.div ? "Pro " + d.div + " · " : "") + d.rank + "e au général · " + d.total + " pts")),
      h("table", { class: "oltab" }, h("thead", {}, h("tr", {}, h("th", {}, "Type de tir"), h("th", { class: "r" }, "2 pts"), h("th", { class: "r" }, "3 pts"))),
        h("tbody", {}, d.kinds.map(k => h("tr", {}, h("td", {}, k), h("td", { class: "r" }, cellTxt(d.cell(k, 2))), h("td", { class: "r" }, cellTxt(d.cell(k, 3))))))),
      h("p", { class: "sub" }, "Sans opposition : " + pctTxt(d.free.m, d.free.a) + "  ·  Avec opposition : " + pctTxt(d.opp.m, d.opp.a) + (d.weeks.length ? "  ·  Points par séance : " + d.weeks.join(", ") : "")))];
  }
  async function printNode(pid, tsId) {
    const d = await playerStats(pid, tsId); if (!d) return null;
    return h("div", { class: "psec" }, h("h3", {}, "Tir : Olympic Shooting"),
      h("div", { class: "bkpis" }, [["Sans opposition", pctTxt(d.free.m, d.free.a)], ["Avec opposition", pctTxt(d.opp.m, d.opp.a)], ["Classement général", d.rank + "e sur " + d.n], ["Points", d.total]].map(([l, x]) => h("div", {}, h("b", {}, x), h("span", {}, l)))),
      h("table", { class: "oltab" }, h("thead", {}, h("tr", {}, h("th", {}, "Type de tir"), h("th", { class: "r" }, "2 pts"), h("th", { class: "r" }, "3 pts"))),
        h("tbody", {}, d.kinds.map(k => h("tr", {}, h("td", {}, k), h("td", { class: "r" }, cellTxt(d.cell(k, 2))), h("td", { class: "r" }, cellTxt(d.cell(k, 3))))))));
  }

  window.Olympic = { ensureBlock, addToMondays, openFromSession, playerNodes, printNode, isOlympicBlock: b => !!(b && b.olympic) };
  Object.assign(window.Views, { olympic: view, olympicLive: liveView, olympicRank: rankView, olympicSession: sessionView });
})();
