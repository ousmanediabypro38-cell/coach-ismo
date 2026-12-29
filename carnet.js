// Carnet d'entraînement : séances, blocs détaillés, présences et groupes, bibliothèque d'exercices.
(function () {
  const DB = window.DB, U = () => window.UI, K = () => window.CalUtil;
  const h = (...a) => U().h(...a);
  const INTENSITY = { legere: "Légère", moyenne: "Moyenne", forte: "Forte" };
  const STATUS = { prevue: "Prévue", faite: "Faite", annulee: "Annulée" };
  const THEMES = ["Tir", "Finition", "Passe et dribble", "Défense individuelle", "Défense collective", "Rebond", "Transition", "Attaque placée", "Jeu à 5 contre 5", "Physique et athlétique", "Dextérité", "Échauffement", "Récupération"];
  // Quand un exercice n'a pas de thème, on le range d'après ses mots-clés (c'est affiché ; le thème que tu choisis a toujours priorité).
  const GUESS = [["Échauffement", /echauff|warm/], ["Tir", /\btirs?\b|shoot|catch|lancer|3 points|trois points/], ["Finition", /finition|lay-?up|dunk|\bcoupe\b|drive/], ["Défense collective", /defense collective|aide|rotation|zone|press/], ["Défense individuelle", /defens|close-?out|1c1|1 contre 1|slide|stopper/], ["Rebond", /rebond|box ?out/], ["Transition", /transition|contre-?attaque|montee|\b3 ?c ?2|2 ?c ?1/], ["Passe et dribble", /passe|dribble|dribl|jonglage|slalom/], ["Attaque placée", /attaque|systeme|pick|ecran|jeu placé|horns|motion/], ["Jeu à 5 contre 5", /5 ?c ?5|5 contre 5|match|oppos|jeu libre/], ["Physique et athlétique", /physique|echelle|gainage|vitesse|force|course|sprint|plio|souplesse|etirement/], ["Dextérité", /dexterite|reflexe|tennis|coordination|rythme/], ["Récupération", /recup|retour au calme/]];
  const norm0 = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const themeOf = x => { if (x.theme) return x.theme; const t = norm0([x.title, x.systems, x.description].join(" ")); const g = GUESS.find(([, re]) => re.test(t)); return g ? g[0] : (x.kind === "echauffement" ? "Échauffement" : x.kind === "physique" ? "Physique et athlétique" : "Sans thème"); };
  const KINDS = { physique: "Préparation physique", echauffement: "Échauffement", exercice: "Exercice", jeu: "Phase de jeu", autre: "Autre" };
  const ATT = { present: "Présent", absent: "Absent", blesse: "Blessé" };
  const GROUPS = ["1", "2", "3"];
  const TZ = "Europe/Paris";
  const monthFmt = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, month: "short" });
  const dayNum = new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric" });
  const state = { mode: "week", wk: 0, filter: [], scope: "future", editBlock: null, editSid: null, newKind: null, lib: { q: "", kind: "" }, draft: null };
  const DKEY = "ismo_blockdraft";
  try { state.draft = JSON.parse(localStorage.getItem(DKEY) || "null"); } catch (e) {}
  const putDraft = d => { state.draft = d; try { d ? localStorage.setItem(DKEY, JSON.stringify(d)) : localStorage.removeItem(DKEY); } catch (e) {} };

  window.CarnetState = state;

  async function context() {
    const teams = await U().loadTeams();
    const info = Object.fromEntries(teams.map(x => [x.ts.id, x]));
    const sessions = await DB.live("sessions");
    const blocks = await DB.live("session_blocks");
    const bySession = {};
    for (const b of blocks) (bySession[b.session_id] = bySession[b.session_id] || []).push(b);
    for (const k in bySession) bySession[k].sort((a, b) => a.position - b.position);
    return { teams, info, sessions, bySession };
  }
  const teamName = (s, c) => (c.info[s.team_season_id] ? c.info[s.team_season_id].team.name : "Sans équipe");
  const hasDur = b => b.duration_min !== null && b.duration_min !== undefined && b.duration_min !== "" && +b.duration_min > 0;
  const total = list => (list || []).reduce((n, b) => n + (hasDur(b) ? +b.duration_min : 0), 0);
  const endIso = s => new Date(Date.parse(s.starts_at) + (s.duration_min || 90) * 60000).toISOString();
  const statusChip = s => h("span", { class: "pill " + (s.status === "faite" ? "ok" : s.status === "annulee" ? "bad" : "") }, STATUS[s.status || "prevue"]);
  const BLOCK_FIELDS = ["kind", "title", "duration_min", "setup", "description", "coaching_points", "variants", "systems", "material"];

  // Identifiant stable d'une présence (séance + joueur) : deux appareils ne créent jamais de doublon.
  async function attId(sessionId, playerId) {
    try {
      const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(sessionId + ":" + playerId));
      const x = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
      return x.slice(0, 8) + "-" + x.slice(8, 12) + "-4" + x.slice(13, 16) + "-8" + x.slice(17, 20) + "-" + x.slice(20, 32);
    } catch (e) { return DB.uuid(); }
  }

  const tabs = active => h("div", { class: "chips filter" },
    h("button", { class: "chip" + (active === "week" ? " on" : ""), onclick: () => { state.mode = "week"; U().setView({ name: "carnet" }); } }, "Semaine"),
    h("button", { class: "chip" + (active === "sessions" ? " on" : ""), onclick: () => { state.mode = "list"; U().setView({ name: "carnet" }); } }, "Toutes les séances"),
    h("button", { class: "chip" + (active === "library" ? " on" : ""), onclick: () => U().setView({ name: "library" }) }, "Exercices"));

  // ---------- liste des séances ----------
  async function carnetView() {
    if (state.mode === "week") return weekView();
    const c = await context();
    const today = K().todayKey();
    const inFilter = s => !state.filter.length || state.filter.includes(s.team_season_id);
    const future = state.scope === "future";
    const list = c.sessions.filter(inFilter).filter(s => future ? K().dkey(s.starts_at) >= today : K().dkey(s.starts_at) < today)
      .sort((a, b) => future ? a.starts_at.localeCompare(b.starts_at) : b.starts_at.localeCompare(a.starts_at));
    // entraînements du calendrier sans page de séance : une page se crée en un appui (présences, constat, bilan)
    const gh = (await DB.live("events")).filter(e => e.kind === "entrainement" && !e.deleted_at && e.status !== "annule" && e.team_season_id && c.info[e.team_season_id] && inFilter(e) && (future ? K().dkey(e.starts_at) >= today : K().dkey(e.starts_at) < today)
      && !c.sessions.some(x => !x.deleted_at && x.team_season_id === e.team_season_id && K().dkey(x.starts_at) === K().dkey(e.starts_at)));
    const all = [...list.map(s => ({ t: s.starts_at, s })), ...gh.map(e => ({ t: e.starts_at, e }))].sort((a, b) => future ? a.t.localeCompare(b.t) : b.t.localeCompare(a.t));
    const openGhost = async e => {
      const ses = await DB.save("sessions", { team_season_id: e.team_season_id, starts_at: e.starts_at, duration_min: e.ends_at ? Math.max(15, Math.round((Date.parse(e.ends_at) - Date.parse(e.starts_at)) / 60000)) : 90, venue_id: e.venue_id || null, title: null, status: new Date(e.starts_at).getTime() < Date.now() ? "faite" : "prevue" });
      U().setView({ name: "session", id: ses.id });
    };
    const scope = (k, label) => h("button", { class: "chip" + (state.scope === k ? " on" : ""), onclick: () => { state.scope = k; U().setView({ name: "carnet" }); } }, label);
    return [
      h("div", { class: "row" }, h("h2", {}, "Carnet d'entraînement"),
        h("div", { class: "btns" }, h("button", { class: "ghost", onclick: () => U().setView({ name: "importJson" }) }, Icon("upload", 18), "Importer"),
          h("button", { onclick: () => U().setView({ name: "sessionForm" }) }, Icon("plus", 18), "Nouvelle séance"))),
      tabs("sessions"),
      (() => { const d = state.draft, ses = d && c.sessions.find(x => x.id === d.sid); if (!ses) return null;
        return h("button", { class: "item btnitem", style: "border-color:var(--green)", onclick: () => U().setView({ name: "session", id: ses.id }) },
          h("div", { style: "flex:1;text-align:left" }, h("strong", {}, "Bloc en cours de saisie"), h("div", { class: "sub" }, (d.d && d.d.title ? d.d.title + " — " : "") + (ses.title || "Séance") + " · " + teamName(ses, c) + ". Appuie pour reprendre où tu t'étais arrêté.")), Icon("chevR", 18)); })(),
      h("div", { class: "chips filter" }, scope("future", "À venir"), scope("past", "Passées"),
        c.teams.map(x => h("button", { class: "chip" + (state.filter.includes(x.ts.id) ? " on" : ""), onclick: () => {
          state.filter = state.filter.includes(x.ts.id) ? state.filter.filter(i => i !== x.ts.id) : [...state.filter, x.ts.id]; U().setView({ name: "carnet" });
        } }, x.team.name))),
      all.length ? all.map(it => { if (it.e) { const e = it.e; return h("button", { class: "item btnitem", style: "border-style:dashed", onclick: () => openGhost(e) },
          h("div", { class: "date-tile" }, h("span", { class: "d" }, dayNum.format(new Date(e.starts_at))), h("span", { class: "m" }, monthFmt.format(new Date(e.starts_at)))),
          h("div", { style: "flex:1;min-width:0" }, h("strong", {}, "Entraînement"), h("div", { class: "sub" }, teamName(e, c) + " — " + K().hm(e.starts_at) + " · du calendrier, page pas encore ouverte")),
          h("div", { class: "chips" }, h("span", { class: "pill warn" }, "Ouvrir la page"))); }
        const s = it.s;
        const bl = c.bySession[s.id] || [];
        return h("button", { class: "item btnitem", onclick: () => U().setView({ name: "session", id: s.id }) },
          h("div", { class: "date-tile" }, h("span", { class: "d" }, dayNum.format(new Date(s.starts_at))), h("span", { class: "m" }, monthFmt.format(new Date(s.starts_at)))),
          h("div", { style: "flex:1;min-width:0" }, h("strong", {}, s.title || "Séance"),
            h("div", { class: "sub" }, teamName(s, c) + " — " + K().hm(s.starts_at) + ", " + (s.duration_min || 90) + " min"
              + (bl.length ? " — " + bl.length + " bloc" + (bl.length > 1 ? "s" : "") : " — déroulé à construire"))),
          h("div", { class: "chips" }, s.intensity ? h("span", { class: "pill" }, INTENSITY[s.intensity]) : null, statusChip(s)));
      }) : U().empty("clipboard", future ? "Aucune séance à venir" : "Aucune séance passée",
        "Prépare ta prochaine séance : thème, objectif, déroulé en blocs, présences, et note le bilan après l'entraînement.",
        future ? h("button", { onclick: () => U().setView({ name: "sessionForm" }) }, Icon("plus", 18), "Créer une séance") : null),
    ];
  }

  // ---------- création, modification, copie ----------
  async function sessionForm(v) {
    const c = await context();
    const old = v.id ? await DB.get("sessions", v.id) : null;
    const src = old || (v.dupFrom ? await DB.get("sessions", v.dupFrom) : null) || {};
    const dupe = !!v.dupFrom;
    const tsSel = h("select", { required: true }, h("option", { value: "" }, "— choisir —"),
      c.teams.map(x => h("option", { value: x.ts.id, selected: src.team_season_id === x.ts.id }, x.team.name + " · " + x.season.label)));
    const date = h("input", { type: "date", required: true, value: !dupe && src.starts_at ? K().dkey(src.starts_at) : K().todayKey() });
    const time = h("input", { type: "time", required: true, value: src.starts_at ? K().hm(src.starts_at) : "18:30" });
    const dur = h("input", { type: "number", min: 15, step: 5, value: src.duration_min || 90 });
    const title = h("input", { value: src.title || "", placeholder: "ex. Transition défense-attaque" });
    const obj = h("textarea", { rows: 3, placeholder: "Ce que les joueurs doivent savoir faire à la fin de la séance" }, src.objective || "");
    const vens = (await DB.live("venues")).sort((a, b) => a.name.localeCompare(b.name));
    const vSel = h("select", {}, h("option", { value: "" }, "— salle non précisée —"), vens.map(x => h("option", { value: x.id, selected: src.venue_id === x.id }, x.name + (x.city ? " · " + x.city : ""))));
    const inten = h("select", {}, h("option", { value: "" }, "—"), Object.entries(INTENSITY).map(([k, l]) => h("option", { value: k, selected: src.intensity === k }, l)));
    const back = () => U().setView(old ? { name: "session", id: old.id } : v.dupFrom ? { name: "session", id: v.dupFrom } : { name: "carnet" });
    return h("form", { class: "card", onsubmit: async e => {
      e.preventDefault();
      const data = { team_season_id: tsSel.value || null, starts_at: K().toISO(date.value, time.value), duration_min: +dur.value || 90,
        title: title.value.trim() || null, objective: obj.value.trim() || null, intensity: inten.value || null, venue_id: vSel.value || null };
      const saved = await DB.save("sessions", old ? { ...old, ...data } : { ...data, status: "prevue" });
      if (dupe) {
        const bl = (await DB.live("session_blocks")).filter(b => b.session_id === v.dupFrom).sort((a, b) => a.position - b.position);
        for (const b of bl.filter(x => !x.olympic || !window.Olympic)) {
          const nb = { session_id: saved.id, position: b.position, exercise_id: b.exercise_id || null };
          BLOCK_FIELDS.forEach(f => { nb[f] = b[f] === undefined ? null : b[f]; });
          if (b.olympic) nb.olympic = true;
          await DB.save("session_blocks", nb);
        }
      }
      U().setView({ name: "session", id: saved.id });
    } },
      h("h2", {}, old ? "Modifier la séance" : dupe ? "Copier la séance" : "Nouvelle séance"),
      dupe ? h("p", { class: "sub" }, "Choisis la nouvelle date. Le déroulé est copié ; les présences et le bilan repartent de zéro.") : null,
      U().field("Équipe", tsSel), h("div", { class: "two" }, U().field("Date", date), U().field("Heure", time)),
      U().field("Durée de la séance (minutes)", dur), vens.length ? U().field("Salle", vSel) : null, U().field("Thème", title), U().field("Objectif", obj), U().field("Intensité", inten),
      h("button", { type: "submit" }, "Enregistrer"),
      h("button", { type: "button", class: "ghost", onclick: back }, "Annuler"));
  }

  // ---------- présences et groupes ----------
  const nameOf = p => [p.first_name || p.prenom, p.last_name || p.nom].filter(Boolean).join(" ") || "Joueur";
  // Données communes à « Présences » et « Faire les équipes » : effectif + joueurs invités de la séance.
  async function attData(s, rerender) {
    const [mem, pl, att, ansAll] = await Promise.all([DB.live("memberships"), DB.live("players"), DB.live("session_attendance"), DB.live("session_answers").catch(() => [])]);
    const ans = Object.fromEntries(ansAll.filter(a => a.session_id === s.id).map(a => [a.player_id, a]));
    const P = Object.fromEntries(pl.map(p => [p.id, p]));
    const renf = new Set(mem.filter(m => m.team_season_id === s.team_season_id && m.squad === "renfort").map(m => m.player_id));
    const roster = mem.filter(m => m.team_season_id === s.team_season_id && P[m.player_id] && m.squad !== "renfort")
      .map(m => ({ m, p: P[m.player_id] }))
      .sort((a, b) => (a.m.jersey_number ?? 999) - (b.m.jersey_number ?? 999) || (a.p.last_name || a.p.nom || "").localeCompare(b.p.last_name || b.p.nom || ""));
    const mine = Object.fromEntries(att.filter(a => a.session_id === s.id).map(a => [a.player_id, a]));
    for (let i = roster.length - 1; i >= 0; i--) if (window.Memorial.gone(roster[i].p, s.starts_at) && !mine[roster[i].p.id]) roster.splice(i, 1);
    const inRoster = new Set(roster.map(r => r.p.id));
    const guests = Object.values(mine).filter(a => !inRoster.has(a.player_id) && P[a.player_id]).map(a => ({ m: null, p: P[a.player_id], guest: true, renfort: renf.has(a.player_id) }))
      .sort((a, b) => nameOf(a.p).localeCompare(nameOf(b.p)));
    const set = async (p, patch, quiet) => {
      const cur = mine[p.id] || { id: await attId(s.id, p.id), session_id: s.id, player_id: p.id, status: "present", group_label: null };
      const next = { ...cur, ...patch };
      if (next.status !== "present") { next.group_label = null; next.late_min = null; }
      const wasComplete = roster.every(r => mine[r.p.id]), lastOne = roster.filter(r => !mine[r.p.id]).length === 1 && !mine[p.id];
      await DB.save("session_attendance", next); rerender();
      if (lastOne && !wasComplete && window.PresenceUtil && !quiet) setTimeout(() => window.PresenceUtil.confirm(s, rerender), 250);   // dernier joueur noté : fenêtre de confirmation
    };
    return { roster, guests, mine, ans, P, set, renf, all: [...roster, ...guests], status: p => (mine[p.id] ? mine[p.id].status : null) };
  }

  // Ajout d'un joueur qui n'est pas dans l'équipe (essai, autre club, joueur de passage)
  async function addGuest(s, d, rerender) {
    const pl = await DB.live("players"), inRoster = new Set(d.roster.map(r => r.p.id)), already = new Set(d.guests.map(g => g.p.id));
    const renf = d.renf || new Set();
    const others = pl.filter(p => !inRoster.has(p.id) && !already.has(p.id) && !window.Memorial.gone(p, s.starts_at)).sort((a, b) => (renf.has(b.id) ? 1 : 0) - (renf.has(a.id) ? 1 : 0) || (b.guest ? 1 : 0) - (a.guest ? 1 : 0) || nameOf(a).localeCompare(nameOf(b)));
    const pick = h("select", {}, h("option", { value: "" }, "— renfort R3 ou joueur déjà connu —"),
      others.map(p => h("option", { value: p.id }, nameOf(p) + (renf.has(p.id) ? " (renfort R3)" : "") + (p.guest ? " (invité" + (p.guest_club ? ", " + p.guest_club : "") + ")" : ""))));
    const fn = h("input", { placeholder: "Prénom" }), ln = h("input", { placeholder: "Nom (facultatif)" }), club = h("input", { placeholder: "Club d'origine (facultatif)" });
    const body = h("div", {}, h("p", { class: "sub" }, "Le joueur est ajouté à cette séance seulement. Il n'entre pas dans ton effectif."),
      U().field("Joueur déjà connu", pick), h("p", { class: "sub", style: "text-align:center" }, "ou nouveau joueur"), U().field("Prénom", fn), U().field("Nom", ln), U().field("Club d'origine", club));
    window.Modal.open({ title: "Ajouter un renfort ou un invité", body, actions: [{ label: "Annuler", close: true }, { label: "Ajouter", primary: true, close: true, onclick: async () => {
      let pid = pick.value;
      if (!pid) {
        if (!fn.value.trim() && !ln.value.trim()) { U().toast("Choisis un joueur ou écris un prénom."); return false; }
        const p = await DB.save("players", { first_name: fn.value.trim() || null, last_name: ln.value.trim() || null, guest: true, guest_club: club.value.trim() || null });
        pid = p.id;
      }
      await DB.save("session_attendance", { id: await attId(s.id, pid), session_id: s.id, player_id: pid, status: "present", group_label: null });
      U().toast("Joueur invité ajouté."); rerender();
    } }] });
  }

  // Lien de réponse pour les joueurs (même principe que pour les matchs)
  function pollCard(s, team, rerender) {
    const url = s.poll_token ? new URL("reponse.html?s=" + s.poll_token, location.href).href : null;
    const minors = team && /u\s*\d{2}|\bu1\d|cadet|minime|poussin|benjamin/i.test(team.name);
    const make = async () => {
      if (minors && !confirm("Cette équipe est composée de mineurs. Le lien affiche les prénoms des joueurs à toute personne qui l'a. Créer quand même le lien ?")) return;
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      const cur = await DB.get("sessions", s.id); cur.poll_token = Array.from(b, x => x.toString(16).padStart(2, "0")).join(""); await DB.save("sessions", cur); rerender();
    };
    const share = async () => {
      const text = "Présence à l'entraînement du " + K().cap(K().dayFmt.format(new Date(s.starts_at))) + " : réponds ici (30 secondes)";
      try { if (navigator.share) { await navigator.share({ text, url }); return; } } catch (x) { if (x && x.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(text + "\n" + url); U().toast("Lien copié : colle-le dans ton groupe."); } catch (x) { U().toast("Copie impossible : " + url); }
    };
    return !url ? [h("p", { class: "sub" }, "Crée un lien à envoyer dans ton groupe. Chaque joueur choisit son prénom et répond « Je viens », « Je viens en retard », « Peut-être » ou « Je ne viens pas ». Un mot est obligatoire pour un retard, un « peut-être » ou une absence."),
        h("div", { class: "btns wrap" }, h("button", { class: "small", onclick: make }, "Créer le lien de réponse"))]
      : [h("p", { class: "sub" }, s._dirty ? "Le lien sera actif dès que l'appli aura synchronisé (pastille verte en haut). Attends avant de l'envoyer." : "Lien prêt. Il se ferme 1 h après le début de la séance."),
        h("input", { readonly: "true", value: url, onfocus: ev => ev.target.select() }),
        h("div", { class: "btns wrap" },
          h("button", { class: "small", onclick: share }, Icon("upload", 16), "Envoyer le lien"),
          h("button", { class: "small ghost", onclick: async () => { if (window.AppSync) await window.AppSync(true); rerender(); } }, "Actualiser les réponses"),
          h("button", { class: "small ghost danger", onclick: async () => { if (!confirm("Désactiver ce lien ? Les joueurs ne pourront plus répondre avec.")) return; const cur = await DB.get("sessions", s.id); cur.poll_token = null; await DB.save("sessions", cur); rerender(); } }, "Désactiver"))];
  }

  async function attendanceSection(s, rerender) {
    if (!s.team_season_id) return h("p", { class: "sub" }, "Choisis une équipe pour la séance afin de faire l'appel.");
    const d = await attData(s, rerender), { roster, guests, mine, set, status, ans } = d;
    const addBtn = h("button", { class: "small ghost", onclick: () => addGuest(s, d, rerender) }, Icon("plus", 16), "Renfort R3 / invité");
    if (!roster.length && !guests.length) return h("div", {}, h("p", { class: "sub" }, "Aucun joueur dans l'effectif de cette équipe."), addBtn);
    const count = k => d.all.filter(r => status(r.p) === k).length;
    const noted = d.all.filter(r => status(r.p)).length;
    const groupCounts = GROUPS.map(g => [g, d.all.filter(r => mine[r.p.id] && mine[r.p.id].status === "present" && mine[r.p.id].group_label === g).length]).filter(x => x[1]);
    const AL = { present: "viendra", retard: "viendra en retard", peut_etre: "peut-être", absent: "ne viendra pas" };
    const detail = (p, st, a) => {
      const r = ans[p.id], kids = [];
      if (r) kids.push(h("span", { class: "pill " + (r.answer === "present" ? "ok" : r.answer === "absent" ? "bad" : "warn") }, "Réponse : " + AL[r.answer] + (r.late_min ? " (~" + r.late_min + " min)" : "")), r.note ? h("span", { class: "sub" }, "« " + r.note + " »") : null);
      if (st) {
        const note = h("input", { class: "att-note", placeholder: st === "present" ? "Constat (facultatif)" : "Motif (facultatif)", value: a.note || "" }); note.addEventListener("change", () => set(p, { note: note.value.trim() || null }, true));
        if (st === "present") { const late = h("input", { type: "number", min: 0, max: 90, class: "att-late", placeholder: "0", value: a.late_min || "" }); late.addEventListener("change", () => set(p, { late_min: late.value ? Math.max(0, +late.value) : null }, true)); kids.push(h("label", { class: "att-lbl" }, "Retard (min)", late)); }
        kids.push(note);
      }
      return kids.length ? h("div", { class: "att-det" }, kids) : null;
    };
    const rowOf = ({ m, p, guest }) => {
      const st = status(p), a = mine[p.id];
      return h("div", { class: "att-wrap" }, h("div", { class: "att-row" },
        h("div", { class: "att-name" }, h("span", { class: "num" }, m && m.jersey_number != null ? String(m.jersey_number) : guest ? "+" : "–"), h("span", {}, nameOf(p), guest ? h("small", { class: "sub", style: "margin-left:6px" }, (d.renf && d.renf.has(p.id) ? "renfort R3" : "invité") + (p.guest_club ? " · " + p.guest_club : "")) : null)),
        h("div", { class: "seg", role: "group", "aria-label": "Présence de " + nameOf(p) }, Object.entries(ATT).map(([k, l]) =>
          h("button", { type: "button", class: "segb " + k + (st === k ? " on" : ""), onclick: () => set(p, { status: k }) }, l)),
          guest ? h("button", { type: "button", class: "segb", "aria-label": "Retirer de la séance", onclick: async () => { await DB.remove("session_attendance", mine[p.id]); rerender(); } }, Icon("trash", 14)) : null),
        st === "present" ? h("div", { class: "seg grp", role: "group", "aria-label": "Groupe de " + nameOf(p) }, GROUPS.map(g =>
          h("button", { type: "button", class: "segb" + (a.group_label === g ? " on" : ""), "aria-label": "Groupe " + g, onclick: () => set(p, { group_label: a.group_label === g ? null : g }, true) }, g))) : h("div", { class: "seg grp ph" })), detail(p, st, a));
    };
    return h("div", {},
      h("div", { class: "row tight" },
        h("div", { class: "sub" }, noted ? count("present") + " présent" + (count("present") > 1 ? "s" : "") + ", " + count("absent") + " absent" + (count("absent") > 1 ? "s" : "") + ", " + count("blesse") + " blessé" + (count("blesse") > 1 ? "s" : "")
          + (groupCounts.length ? " — " + groupCounts.map(([g, n]) => "groupe " + g + " : " + n).join(", ") : "") : "Appel pas encore fait."),
        h("button", { class: "small ghost", onclick: async () => { for (const r of roster) if (!mine[r.p.id]) { const id = await attId(s.id, r.p.id); await DB.save("session_attendance", { id, session_id: s.id, player_id: r.p.id, status: "present", group_label: null }); } rerender(); } }, Icon("check", 16), "Tous présents")),
      h("div", { class: "btns wrap", style: "margin:8px 0" },
        h("button", { class: "small ghost", onclick: () => window.PresenceUtil.byList(s, rerender) }, Icon("users", 16), "Appel par liste de prénoms"),
        h("button", { class: "small", onclick: () => window.PresenceUtil.confirm(s, rerender) }, Icon("check", 16), "Valider l'appel"), addBtn,
        Object.keys(ans).length ? h("button", { class: "small ghost", onclick: async () => {
          let n = 0; for (const r of roster) { const x = ans[r.p.id]; if (!x || mine[r.p.id] || x.answer === "peut_etre") continue;
            await DB.save("session_attendance", { id: await attId(s.id, r.p.id), session_id: s.id, player_id: r.p.id, status: x.answer === "absent" ? "absent" : "present", group_label: null, late_min: x.answer === "retard" ? (x.late_min || null) : null, note: x.note || null }); n++; }
          U().toast(n ? n + " réponse(s) reprise(s) dans l'appel." : "Rien à reprendre : l'appel est déjà noté pour ceux qui ont répondu."); rerender(); } }, Icon("check", 16), "Reprendre les réponses") : null),
      h("div", { class: "att" }, roster.map(rowOf), guests.length ? h("p", { class: "sub", style: "margin:14px 0 2px" }, "Renforts et invités (hors effectif de base)") : null, guests.map(rowOf)));
  }

  // Tableau des équipes : uniquement les présents, pour répartir les joueurs en groupes.
  async function buildTeams(s, rerender) {
    if (!s.team_season_id) return h("p", { class: "sub" }, "Choisis une équipe pour la séance.");
    const d = await attData(s, rerender), { mine, set } = d;
    const here = d.all.filter(r => d.status(r.p) === "present");
    if (!here.length) return h("p", { class: "sub" }, "Fais d'abord l'appel : les joueurs présents apparaîtront ici pour former les équipes.");
    const sorted = [...here].sort((a, b) => nameOf(a.p).localeCompare(nameOf(b.p)));
    const n = g => here.filter(r => mine[r.p.id].group_label === g).length, none = here.filter(r => !mine[r.p.id].group_label).length;
    return h("div", {},
      h("div", { class: "sub" }, here.length + " présent" + (here.length > 1 ? "s" : "") + " — " + (GROUPS.map(g => n(g) ? "équipe " + g + " : " + n(g) : null).filter(Boolean).concat(none ? ["sans équipe : " + none] : []).join(", "))),
      h("div", { class: "att" }, sorted.map(({ m, p, guest }) => {
        const a = mine[p.id];
        return h("div", { class: "att-row teamrow" },
          h("div", { class: "att-name" }, h("span", { class: "num" }, m && m.jersey_number != null ? String(m.jersey_number) : guest ? "+" : "–"), h("span", {}, nameOf(p), guest ? h("small", { class: "sub", style: "margin-left:6px" }, "invité") : null)),
          h("div", { class: "seg grp", role: "group", "aria-label": "Équipe de " + nameOf(p) }, GROUPS.map(g =>
            h("button", { type: "button", class: "segb" + (a.group_label === g ? " on" : ""), "aria-label": "Équipe " + g, onclick: () => set(p, { group_label: a.group_label === g ? null : g }, true) }, g))));
      })),
      h("button", { class: "small ghost", style: "margin-top:10px", onclick: async () => { for (const r of here) if (mine[r.p.id].group_label) await DB.save("session_attendance", { ...mine[r.p.id], group_label: null }); rerender(); } }, "Tout remettre à zéro"));
  }

  // Équipes de la séance, visibles d'un coup d'œil en haut de la fiche
  async function groupsCard(s) {
    const [mem, pl, att] = await Promise.all([DB.live("memberships"), DB.live("players"), DB.live("session_attendance")]);
    const P = Object.fromEntries(pl.map(p => [p.id, p])), J = {};
    mem.filter(m => m.team_season_id === s.team_season_id).forEach(m => { J[m.player_id] = m.jersey_number; });
    const mine = att.filter(a => a.session_id === s.id && P[a.player_id]);
    if (!mine.some(a => a.status === "present" && a.group_label)) return null;
    const nm = a => { const p = P[a.player_id]; return [p.first_name, p.last_name].filter(Boolean).join(" ") || "Joueur"; };
    const by = f => mine.filter(f).sort((a, b) => nm(a).localeCompare(nm(b)));
    const cols = GROUPS.map(g => [g, by(a => a.status === "present" && a.group_label === g)]).filter(x => x[1].length);
    const free = by(a => a.status === "present" && !a.group_label);
    const out = by(a => a.status !== "present");
    const col = (title, list, cls) => h("div", { class: "gcol " + (cls || "") }, h("div", { class: "gtitle" }, title, h("span", {}, String(list.length))),
      list.map(a => h("div", { class: "gname" }, nm(a))));
    return h("section", { class: "card" }, h("h3", { class: "tight" }, "Équipes de la séance"),
      h("div", { class: "groups" }, cols.map(([g, l]) => col("Équipe " + g, l)), free.length ? col("Sans équipe", free, "dim") : null),
      out.length ? h("p", { class: "sub", style: "margin:12px 0 0" }, out.map(a => nm(a) + " (" + ATT[a.status].toLowerCase() + ")").join(", ")) : null);
  }

  // Équipes propres à un exercice : tm = { n: 2..4, map: { playerId: "1".."4" } } (null = mêmes équipes que la séance)
  const teamLines = (tm, P) => {
    if (!tm || !tm.map) return [];
    const nm = id => [P[id].first_name, P[id].last_name].filter(Boolean).join(" ") || "Joueur";
    const out = [];
    for (let i = 1; i <= (tm.n || 2); i++) { const names = Object.keys(tm.map).filter(id => tm.map[id] === String(i) && P[id]).map(nm).sort((a, b) => a.localeCompare(b)); if (names.length) out.push([i, names]); }
    return out;
  };
  window.SessionTeams = { lines: teamLines };

  // ---------- fiche d'une séance ----------
  async function sessionView(v) {
    const c = await context();
    const s = await DB.get("sessions", v.id);
    if (!s || s.deleted_at) { U().setView({ name: "carnet" }); return []; }
    const blocks = c.bySession[s.id] || [];
    if (state.editBlock && state.editSid !== s.id) state.editBlock = null;
    if (state.draft && state.draft.sid === s.id && !state.editBlock) {   // bloc en cours de saisie quitté sans valider : on le rouvre
      if (state.draft.bid === "new" || blocks.some(b => b.id === state.draft.bid)) { state.editBlock = state.draft.bid; state.editSid = s.id; state.newKind = state.draft.kind0 || null; }
      else putDraft(null);
    }
    const planned = s.duration_min || 90, used = total(blocks);
    const rerender = () => U().setView({ name: "session", id: s.id });
    let cursor = Date.parse(s.starts_at), known = true; // l'heure d'un bloc n'est affichée que si toutes les durées avant lui sont notées
    const PM = Object.fromEntries((await DB.live("players")).map(p => [p.id, p]));
    const rows = blocks.map((b, i) => {
      const at = known ? new Date(cursor).toISOString() : null;
      if (hasDur(b)) cursor += +b.duration_min * 60000; else known = false;
      if (state.editBlock === b.id) return blockForm(s, b, blocks, rerender);
      const swap = async j => { const o = blocks[j]; const p = b.position; b.position = o.position; o.position = p; await DB.save("session_blocks", b); await DB.save("session_blocks", o); rerender(); };
      const part = (label, txt) => txt ? h("p", {}, h("b", {}, label + " : "), txt) : null;
      return h("div", { class: "block" },
        h("div", { class: "at" }, at ? K().hm(at) : "–"),
        h("div", { class: "body" },
          h("div", { class: "btitle" }, b.kind ? h("span", { class: "kind k-" + b.kind }, KINDS[b.kind]) : null, h("strong", {}, b.title)),
          part("Mise en place", b.setup), part("Déroulement", b.description), part("Axes techniques", b.coaching_points),
          b.olympic ? h("div", { class: "btns wrap" }, h("button", { class: "small", onclick: () => window.Olympic && Olympic.openFromSession(s.id) }, "Ouvrir Olympic Shooting"), h("button", { class: "small ghost", onclick: async () => { await DB.remove("session_blocks", b); rerender(); } }, "Retirer de cette séance")) : null,
          part("Variantes", b.variants), b.systems ? h("p", { class: "sys" }, h("b", {}, "Systèmes : "), b.systems) : null, part("Matériel", b.material),
          teamLines(b.teams, PM).length ? h("p", { class: "tmline" }, h("b", {}, "Équipes de l'exo : "), teamLines(b.teams, PM).map(([i, ns]) => i + " : " + ns.join(", ")).join("  ·  ")) : null),
        h("div", { class: "dur" + (hasDur(b) ? "" : " none") }, hasDur(b) ? b.duration_min + " min" : "durée ?"),
        h("div", { class: "acts" },
          i > 0 ? h("button", { class: "ghost icononly", "aria-label": "Monter", onclick: () => swap(i - 1) }, Icon("up", 16)) : null,
          i < blocks.length - 1 ? h("button", { class: "ghost icononly", "aria-label": "Descendre", onclick: () => swap(i + 1) }, Icon("down", 16)) : null,
          h("button", { class: "ghost icononly", "aria-label": "Modifier le bloc", onclick: () => { state.editBlock = b.id; state.editSid = s.id; rerender(); } }, Icon("edit", 16)),
          h("button", { class: "ghost icononly danger", "aria-label": "Supprimer le bloc", onclick: async () => { await DB.remove("session_blocks", b); rerender(); } }, Icon("trash", 16))));
    });
    const startNew = k => { state.editBlock = "new"; state.editSid = s.id; state.newKind = k; rerender(); };
    const bil = (key, label, ph) => {
      const note = h("span", { class: "sub saved" }, "");
      const ta = h("textarea", { rows: 3, placeholder: ph }, s[key] || "");
      ta.addEventListener("change", async () => { const cur = await DB.get("sessions", s.id); cur[key] = ta.value.trim() || null; await DB.save("sessions", cur); note.textContent = "Enregistré ✓"; });
      return h("div", {}, h("label", {}, label), ta, note);
    };
    const ven = s.venue_id ? await DB.get("venues", s.venue_id) : null;
    const att = await attendanceSection(s, rerender);
    const gcard = await groupsCard(s);
    const teamsCard = await buildTeams(s, rerender);
    if (state.scrollDeroule) { state.scrollDeroule = false; setTimeout(() => { const el = document.getElementById("deroule"); if (el) el.scrollIntoView({ block: "start" }); }, 80); }
    const obsCard = window.SuiviUtil ? await window.SuiviUtil.obsForSession(s, rerender) : null;
    return [
      h("button", { class: "small ghost back", onclick: () => { state.editBlock = null; U().setView({ name: "carnet" }); } }, Icon("chevL", 18), "Carnet"),
      h("h2", {}, s.title || "Séance"),
      h("p", { class: "big" }, teamName(s, c) + " — " + K().cap(K().dayFmt.format(new Date(s.starts_at))) + ", " + K().hm(s.starts_at) + " à " + K().hm(endIso(s))),
      ven && !ven.deleted_at ? h("p", { class: "sub" }, h("button", { class: "small ghost", onclick: () => window.VenueUtil.openMaps(ven) }, Icon("pin", 16), ven.name + (ven.city ? " · " + ven.city : ""))) : null,
      h("div", { class: "chips" }, statusChip(s), s.intensity ? h("span", { class: "pill" }, "Intensité " + INTENSITY[s.intensity].toLowerCase()) : null),
      h("div", { class: "btns wrap" },
        h("button", { class: "small", onclick: () => U().setView({ name: "sessionForm", id: s.id }) }, Icon("edit", 18), "Modifier"),
        h("button", { class: "small ghost", onclick: () => U().setView({ name: "sessionForm", dupFrom: s.id }) }, Icon("copy", 18), "Copier vers une autre date"),
        h("button", { class: "small ghost", onclick: () => U().setView({ name: "sessionPrint", id: s.id }) }, Icon("copy", 18), "Imprimer / PDF"),
        h("button", { class: "small ghost", onclick: () => U().setView({ name: "claudePrep", subject: "session", target: s.id }) }, "Préparer pour Claude"),
        h("button", { class: "small ghost danger", onclick: async () => {
          if (!confirm("Supprimer cette séance et son déroulé ?")) return;
          for (const b of blocks) await DB.remove("session_blocks", b);
          await DB.remove("sessions", s); U().setView({ name: "carnet" });
        } }, Icon("trash", 18), "Supprimer")),
      s.objective ? h("section", { class: "card" }, h("h3", { class: "tight" }, "Objectif"), h("p", { style: "margin:8px 0 0;white-space:pre-wrap" }, s.objective)) : null,
      gcard,
      h("h3", { id: "deroule" }, "Déroulé"),
      used ? h("div", { class: "sub" }, used + " min notées sur " + planned + (used > planned ? " : dépasse de " + (used - planned) + " min" : " : il reste " + (planned - used) + " min")) : h("div", { class: "sub" }, "Les durées se notent bloc par bloc, à ta façon."),
      used ? h("div", { class: "meter" + (used > planned ? " over" : "") }, h("i", { style: "width:" + Math.min(100, Math.round(used / planned * 100)) + "%" })) : null,
      h("div", { class: "blocks" }, rows.length ? rows : h("p", { class: "sub" }, "Aucun bloc pour l'instant. Ajoute le premier ci-dessous.")),
      state.editBlock === "new" ? blockForm(s, null, blocks, rerender) : null,
      h("div", { class: "quick" }, Object.entries(KINDS).map(([k, l]) => h("button", { class: "chip", onclick: () => startNew(k) }, "+ " + l))),
      h("h3", {}, "Présences et groupes"),
      s.team_season_id ? h("section", { class: "card" }, h("h3", { class: "tight" }, "Lien de présence pour les joueurs"), pollCard(s, c.info[s.team_season_id] ? c.info[s.team_season_id].team : null, rerender)) : null,
      h("section", { class: "card" }, att),
      h("h3", {}, "Faire les équipes"),
      h("section", { class: "card" }, teamsCard),
      h("h3", {}, "Observations des joueurs"),
      h("section", { class: "card" }, obsCard),
      h("h3", {}, "Bilan de la séance"),
      h("section", { class: "card bilan" },
        bil("bilan_worked", "Ce qui a bien marché", "Exercices ou consignes qui ont fonctionné"),
        bil("bilan_improve", "À améliorer", "Ce qui n'a pas marché, ou les joueurs en difficulté"),
        bil("bilan_next", "Pour la prochaine séance", "À reprendre, à préparer, à vérifier"),
        h("button", { class: s.status === "faite" ? "ghost" : "", onclick: async () => {
          const cur = await DB.get("sessions", s.id); cur.status = cur.status === "faite" ? "prevue" : "faite"; await DB.save("sessions", cur); rerender();
        } }, Icon("check", 18), s.status === "faite" ? "Remettre en « prévue »" : "Marquer comme faite")),
    ];
  }

  // Champs communs bloc / exercice de bibliothèque
  function detailFields(src) {
    const kind = h("select", {}, h("option", { value: "" }, "— type —"), Object.entries(KINDS).map(([k, l]) => h("option", { value: k, selected: src.kind === k }, l)));
    const title = h("input", { required: true, value: src.title || "", placeholder: "ex. 3 contre 2 en transition" });
    const setup = h("textarea", { rows: 3, placeholder: "Placement des joueurs, terrain, groupes" }, src.setup || "");
    const desc = h("textarea", { rows: 4, placeholder: "Comment ça se déroule, les règles" }, src.description || "");
    const coach = h("textarea", { rows: 3, placeholder: "Ce que je veux voir, ce que je corrige" }, src.coaching_points || "");
    const vars = h("textarea", { rows: 2, placeholder: "Variantes, systèmes de points" }, src.variants || "");
    const sys = h("input", { value: src.systems || "", placeholder: "ex. Blanc - pouce - poing" });
    const mat = h("input", { value: src.material || "", placeholder: "ex. 6 plots, 2 ballons" });
    const read = () => ({ kind: kind.value || null, title: title.value.trim(), setup: setup.value.trim() || null, description: desc.value.trim() || null,
      coaching_points: coach.value.trim() || null, variants: vars.value.trim() || null, systems: sys.value.trim() || null, material: mat.value.trim() || null });
    const fill = ex => { kind.value = ex.kind || ""; title.value = ex.title || ""; setup.value = ex.setup || ""; desc.value = ex.description || ""; coach.value = ex.coaching_points || ""; vars.value = ex.variants || ""; sys.value = ex.systems || ""; mat.value = ex.material || ""; };
    const nodes = [U().field("Type", kind), U().field("Titre", title), U().field("Mise en place", setup), U().field("Déroulement", desc),
      U().field("Axes techniques", coach), U().field("Variantes", vars), U().field("Systèmes travaillés", sys), U().field("Matériel", mat)];
    return { nodes, read, fill, kind, title };
  }

  function blockForm(s, b, blocks, rerender) {
    const f = detailFields(b || { kind: state.newKind });
    const dur = h("input", { type: "number", min: 1, step: 1, value: b && hasDur(b) ? b.duration_min : "", placeholder: "à noter" });
    const save = h("input", { type: "checkbox", id: "tolib" });
    let exId = b ? b.exercise_id || null : null;
    const bid = b ? b.id : "new", planned = s.duration_min || 90, others = total(blocks) - (b && hasDur(b) ? +b.duration_min : 0);
    const rest = h("div", { class: "restbar" });
    const upd = () => {
      const left = planned - others - (+dur.value > 0 ? +dur.value : 0);
      rest.className = "restbar" + (left < 0 ? " over" : "");
      rest.replaceChildren(h("b", {}, left >= 0 ? "Il reste " + left + " min" : "Dépasse de " + (-left) + " min"), h("span", {}, " sur " + planned + " min (" + (planned - left) + " min notées" + (+dur.value > 0 ? ", dont ce bloc " + (+dur.value) + " min" : "") + ")"));
    };
    let tm = b && b.teams ? JSON.parse(JSON.stringify(b.teams)) : null;
    const draftNow = () => { const d = f.read(); if (!d.title && !d.setup && !d.description && !d.coaching_points && !d.variants && !d.systems && !d.material && !dur.value && !tm) return; putDraft({ sid: s.id, bid, kind0: state.newKind, d, dur: dur.value, teams: tm, at: Date.now() }); };
    const dr = state.draft && state.draft.sid === s.id && state.draft.bid === bid ? state.draft : null;
    if (dr) { f.fill(dr.d); dur.value = dr.dur || ""; if (dr.teams !== undefined) tm = dr.teams; }
    // --- équipes de cet exercice ---
    const prevTeams = (() => { const before = b ? blocks.filter(x => x.position < b.position) : blocks; return before.filter(x => x.teams && x.teams.map).sort((x, y) => x.position - y.position).pop() || null; })();
    const teamBox = h("div", { class: "tmbox" });
    let pres = null;
    const drawTeams = () => {
      const setTm = v => { tm = v; drawTeams(); draftNow(); };
      const mode = h("div", { class: "seg tmmode", role: "group", "aria-label": "Équipes de cet exercice" },
        h("button", { type: "button", class: "segb" + (!tm ? " on" : ""), onclick: () => setTm(null) }, "Comme la séance"),
        h("button", { type: "button", class: "segb" + (tm ? " on" : ""), onclick: () => setTm(tm || { n: 2, map: {} }) }, "Équipes différentes pour cet exo"));
      const kids = [h("label", {}, "Équipes de cet exercice"), mode];
      if (tm) {
        const n = tm.n || 2;
        if (pres === null) kids.push(h("p", { class: "sub" }, "Chargement des présents…"));
        else if (!pres.length) kids.push(h("p", { class: "sub" }, "Fais d'abord l'appel : seuls les présents (invités compris) peuvent être répartis."));
        else {
          const setN = k => { tm.n = k; for (const id of Object.keys(tm.map)) if (+tm.map[id] > k) delete tm.map[id]; drawTeams(); draftNow(); };
          const assign = (id, g) => { if (tm.map[id] === g) delete tm.map[id]; else tm.map[id] = g; drawTeams(); draftNow(); };
          const shuffle = () => { const ids = pres.map(r => r.p.id); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } tm.map = {}; ids.forEach((id, i) => { tm.map[id] = String(i % n + 1); }); drawTeams(); draftNow(); };
          const fromPrev = () => { if (!prevTeams) return; const ok = new Set(pres.map(r => r.p.id)); tm = { n: prevTeams.teams.n || 2, map: Object.fromEntries(Object.entries(prevTeams.teams.map).filter(([id]) => ok.has(id))) }; drawTeams(); draftNow(); };
          const fromSession = () => { const m = {}; let mx = 2; pres.forEach(r => { if (r.grp) { m[r.p.id] = r.grp; mx = Math.max(mx, +r.grp || 0); } }); tm = { n: Math.min(4, mx), map: m }; drawTeams(); draftNow(); };
          const counts = []; for (let i = 1; i <= n; i++) counts.push("équipe " + i + " : " + pres.filter(r => tm.map[r.p.id] === String(i)).length);
          const none = pres.filter(r => !tm.map[r.p.id]).length;
          kids.push(
            h("div", { class: "seg tmn", role: "group", "aria-label": "Nombre d'équipes" }, [2, 3, 4].map(k => h("button", { type: "button", class: "segb" + (n === k ? " on" : ""), onclick: () => setN(k) }, k + " équipes"))),
            h("div", { class: "btns wrap tmquick" },
              h("button", { type: "button", class: "small ghost", onclick: shuffle }, Icon("refresh", 16), "Mélanger"),
              h("button", { type: "button", class: "small ghost", disabled: !prevTeams, onclick: fromPrev }, Icon("copy", 16), "Copier l'exo précédent"),
              h("button", { type: "button", class: "small ghost", disabled: !pres.some(r => r.grp), onclick: fromSession }, Icon("copy", 16), "Copier la séance")),
            h("div", { class: "sub" }, counts.join(" · ") + (none ? " · sans équipe : " + none : "")),
            h("div", { class: "att" }, pres.map(({ p, m, guest }) => h("div", { class: "att-row teamrow" },
              h("div", { class: "att-name" }, h("span", { class: "num" }, m && m.jersey_number != null ? String(m.jersey_number) : guest ? "+" : "–"), h("span", {}, nameOf(p), guest ? h("small", { class: "sub", style: "margin-left:6px" }, "invité") : null)),
              h("div", { class: "seg grp", role: "group", "aria-label": "Équipe de " + nameOf(p) }, Array.from({ length: n }, (_, i) => String(i + 1)).map(g =>
                h("button", { type: "button", class: "segb" + (tm.map[p.id] === g ? " on" : ""), "aria-label": "Équipe " + g, onclick: () => assign(p.id, g) }, g)))))));
        }
      }
      teamBox.replaceChildren(...kids);
    };
    if (s.team_season_id) attData(s, () => {}).then(d => {
      pres = d.all.filter(r => d.status(r.p) === "present").map(r => ({ p: r.p, m: r.m, guest: r.guest, grp: d.mine[r.p.id].group_label })).sort((a, c) => nameOf(a.p).localeCompare(nameOf(c.p)));
      drawTeams();
    }); else pres = [];
    drawTeams();
    upd();
    const pick = h("select", {}, h("option", { value: "" }, "— choisir un exercice enregistré —"));
    DB.live("exercises").then(list => list.sort((a, c) => a.title.localeCompare(c.title)).forEach(x => pick.append(h("option", { value: x.id }, (x.kind ? KINDS[x.kind] + " · " : "") + x.title))));
    pick.addEventListener("change", async () => { if (!pick.value) return; const ex = await DB.get("exercises", pick.value); if (ex) { f.fill(ex); exId = ex.id; } });
    const form = h("form", { class: "card", style: "margin:10px 0", onsubmit: async e => {
      e.preventDefault();
      const d = f.read();
      if (!d.title) return;
      if (save.checked) { const ex = await DB.save("exercises", { ...d }); exId = ex.id; }
      const data = { ...d, duration_min: dur.value ? Math.max(1, +dur.value) : null, exercise_id: exId, teams: tm && Object.keys(tm.map).length ? { n: tm.n || 2, map: tm.map } : null };
      if (b) await DB.save("session_blocks", { ...b, ...data });
      else await DB.save("session_blocks", { ...data, session_id: s.id, position: blocks.reduce((m, x) => Math.max(m, x.position), -1) + 1 });
      putDraft(null); state.editBlock = null; state.newKind = null; state.scrollDeroule = true; rerender();
    } },
      rest,
      b ? null : U().field("Partir d'un exercice de la bibliothèque", pick),
      f.nodes[0], f.nodes[1], U().field("Durée (minutes)", dur), f.nodes.slice(2), teamBox,
      b ? null : h("label", { class: "check", for: "tolib" }, save, "Enregistrer aussi dans la bibliothèque d'exercices"),
      h("button", { type: "submit" }, "Enregistrer le bloc"),
      h("button", { type: "button", class: "ghost", onclick: () => { putDraft(null); state.editBlock = null; state.newKind = null; rerender(); } }, "Annuler"));
    form.addEventListener("input", () => { upd(); draftNow(); }); form.addEventListener("change", draftNow);
    return form;
  }

  // ---------- bibliothèque d'exercices ----------
  async function libraryView() {
    const all = await DB.live("exercises");
    const q = state.lib.q.trim().toLowerCase();
    const list = all.filter(x => (!state.lib.kind || x.kind === state.lib.kind)
      && (!q || [x.title, x.setup, x.description, x.coaching_points, x.variants, x.systems, x.material].some(t => (t || "").toLowerCase().includes(q))))
      .sort((a, b) => a.title.localeCompare(b.title));
    const groups = {}; for (const x of list) (groups[themeOf(x)] = groups[themeOf(x)] || []).push(x);
    const order = [...THEMES, ...Object.keys(groups).filter(k => !THEMES.includes(k) && k !== "Sans thème"), "Sans thème"].filter(k => groups[k]);
    const search = h("input", { type: "search", placeholder: "Chercher un exercice, un système, du matériel…", value: state.lib.q });
    search.addEventListener("change", () => { state.lib.q = search.value; U().setView({ name: "library" }); });
    const kindChip = (k, l) => h("button", { class: "chip" + (state.lib.kind === k ? " on" : ""), onclick: () => { state.lib.kind = k; U().setView({ name: "library" }); } }, l);
    return [
      h("div", { class: "row" }, h("h2", {}, "Carnet d'entraînement"),
        h("button", { onclick: () => U().setView({ name: "exerciseForm" }) }, Icon("plus", 18), "Nouvel exercice")),
      tabs("library"),
      search,
      h("div", { class: "chips filter" }, kindChip("", "Tous"), Object.entries(KINDS).map(([k, l]) => kindChip(k, l))),
      list.length ? order.map(k => [h("h3", { class: "themehead" }, k + " ", h("span", { class: "sub" }, "(" + groups[k].length + ")")), h("section", { class: "card" }, groups[k].map(x => h("button", { class: "item btnitem", onclick: () => U().setView({ name: "exerciseForm", id: x.id }) },
        h("div", { style: "flex:1;min-width:0" }, h("strong", {}, x.title),
          h("div", { class: "sub" }, [x.systems, x.material].filter(Boolean).join(" — ") || (x.description || "").slice(0, 90))),
        x.kind ? h("span", { class: "kind k-" + x.kind }, KINDS[x.kind]) : null)))])
        : U().empty("clipboard", all.length ? "Aucun résultat" : "Aucun exercice enregistré",
          all.length ? "Essaie un autre mot ou enlève le filtre." : "Crée un exercice ici, ou coche « Enregistrer aussi dans la bibliothèque » quand tu écris un bloc de séance. Tu pourras le reprendre en un geste.",
          all.length ? null : h("button", { onclick: () => U().setView({ name: "exerciseForm" }) }, Icon("plus", 18), "Créer un exercice")),
    ];
  }

  async function exerciseForm(v) {
    const old = v.id ? await DB.get("exercises", v.id) : null;
    const f = detailFields(old || {});
    const theme = h("input", { list: "themelist", value: old && old.theme || "", placeholder: "Auto : " + (old ? themeOf({ ...old, theme: null }) : "choisis ou écris un thème") });
    const dl = h("datalist", { id: "themelist" }, THEMES.map(t => h("option", { value: t })));
    return h("form", { class: "card", onsubmit: async e => {
      e.preventDefault();
      const d = f.read(); if (!d.title) return; d.theme = theme.value.trim() || null;
      await DB.save("exercises", old ? { ...old, ...d } : { ...d });
      U().setView({ name: "library" });
    } },
      h("h2", {}, old ? "Modifier l'exercice" : "Nouvel exercice"), U().field("Thème (pour le classement)", theme), dl, f.nodes,
      h("button", { type: "submit" }, "Enregistrer"),
      h("button", { type: "button", class: "ghost", onclick: () => U().setView({ name: "library" }) }, "Annuler"),
      old ? h("button", { type: "button", class: "ghost danger", onclick: async () => {
        if (!confirm("Supprimer cet exercice de la bibliothèque ? Les séances qui l'utilisent gardent leur copie.")) return;
        await DB.remove("exercises", old); U().setView({ name: "library" });
      } }, Icon("trash", 18), "Supprimer") : null);
  }

  // ---------- vue Semaine : entraînements du lundi au vendredi, matchs le week-end ----------
  const DOW = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  const pad = n => String(n).padStart(2, "0");
  const dk = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const mondayOf = off => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7 * off); return d; };
  const at = (day, hhmm) => { const [a, b] = hhmm.split(":").map(Number); const d = new Date(day); d.setHours(a, b, 0, 0); return d.toISOString(); };
  const mkToken = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, "0")).join(""); };

  async function slotsModal(c, rerender) {
    const rows = [];
    for (const t of c.teams) {
      const cur = (await DB.getMeta("slots_" + t.ts.id)) || [];
      const box = h("div", { class: "chips" });
      const state2 = cur.map(x => ({ ...x }));
      const draw = () => box.replaceChildren(...[state2.map((x, i) => h("span", { class: "pill" }, DOW[x.dow] + " " + x.time + " · " + x.dur + " min ", h("button", { class: "small ghost", onclick: () => { state2.splice(i, 1); draw(); } }, "×")))].flat());
      draw();
      const day = h("select", {}, [1, 2, 3, 4, 5, 6, 7].map(i => h("option", { value: i }, DOW[i])));
      const time = h("input", { type: "time", value: "18:00" }), dur = h("input", { type: "number", value: 90, min: 15, step: 5, style: "width:80px" });
      rows.push({ t, state2 });
      c.__rows = rows;
      rows[rows.length - 1].node = h("div", { class: "card" }, h("strong", {}, t.team.name), box,
        h("div", { class: "btns wrap" }, day, time, dur, h("button", { class: "small", onclick: () => { state2.push({ dow: +day.value, time: time.value || "18:00", dur: +dur.value || 90 }); state2.sort((a, b) => a.dow - b.dow || a.time.localeCompare(b.time)); draw(); } }, "Ajouter ce créneau")));
    }
    window.Modal.open({ title: "Créneaux d'entraînement", body: h("div", {}, h("p", { class: "sub" }, "Indique les jours et heures habituels de chaque équipe : les entraînements apparaissent ensuite chaque semaine tout seuls."), rows.map(r => r.node)),
      actions: [{ label: "Annuler", close: true }, { label: "Enregistrer", primary: true, close: true, onclick: async () => { for (const r of rows) await DB.setMeta("slots_" + r.t.ts.id, r.state2); rerender(); } }] });
  }

  async function weekView() {
    const c = await context();
    const rerender = () => U().setView({ name: "carnet" });
    const mon = mondayOf(state.wk), days = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(d.getDate() + i); return d; });
    const keys = days.map(dk), inF = x => !state.filter.length || state.filter.includes(x.team_season_id);
    const evs = (await DB.live("events")).filter(e => !e.deleted_at && e.team_season_id && c.info[e.team_season_id] && inF(e));
    const [ansAll, attAll] = await Promise.all([DB.live("session_answers").catch(() => []), DB.live("session_attendance")]);
    const slots = {}; for (const t of c.teams) slots[t.ts.id] = (await DB.getMeta("slots_" + t.ts.id)) || [];
    const sessions = c.sessions.filter(x => !x.deleted_at && x.status !== "annulee" && inF(x));
    const ensure = async it => {
      if (it.s) return it.s;
      return await DB.save("sessions", { team_season_id: it.ts, starts_at: it.start, duration_min: it.dur || 90, venue_id: it.venue || null, title: null, status: Date.parse(it.start) < Date.now() ? "faite" : "prevue" });
    };
    const shareLink = async it => {
      let s = await ensure(it);
      if (!s.poll_token) { s = await DB.get("sessions", s.id); s.poll_token = mkToken(); await DB.save("sessions", s); }
      const url = new URL("reponse.html?s=" + s.poll_token, location.href).href;
      if (window.AppSync) { try { await window.AppSync(true); } catch (x) {} }
      const text = "Présence à l'entraînement du " + DOW[(new Date(s.starts_at).getDay() + 6) % 7 + 1].toLowerCase() + " " + K().hm(s.starts_at) + " : réponds ici (30 secondes)";
      try { if (navigator.share) { await navigator.share({ text, url }); rerender(); return; } } catch (x) { if (x && x.name === "AbortError") { rerender(); return; } }
      try { await navigator.clipboard.writeText(text + "\n" + url); U().toast("Lien copié : colle-le dans le groupe de l'équipe."); } catch (x) { U().toast(url); }
      rerender();
    };
    const dayItems = i => {
      const key = keys[i], out = [];
      for (const s of sessions) if (K().dkey(s.starts_at) === key) out.push({ s, ts: s.team_season_id, start: s.starts_at });
      const has = ts => out.some(o => o.ts === ts);
      for (const e of evs) if (e.kind === "entrainement" && e.status !== "annule" && K().dkey(e.starts_at) === key && !has(e.team_season_id)) out.push({ ts: e.team_season_id, start: e.starts_at, dur: e.ends_at ? Math.max(15, Math.round((Date.parse(e.ends_at) - Date.parse(e.starts_at)) / 60000)) : 90, venue: e.venue_id });
      for (const t of c.teams) if (inF({ team_season_id: t.ts.id }) && !has(t.ts.id)) for (const sl of slots[t.ts.id]) if (sl.dow === i + 1) { out.push({ ts: t.ts.id, start: at(days[i], sl.time), dur: sl.dur }); break; }
      return out.sort((a, b) => a.start.localeCompare(b.start));
    };
    const card = it => {
      const s = it.s, past = Date.parse(it.start) < Date.now();
      const att = s ? attAll.filter(a => a.session_id === s.id) : [], ans = s ? ansAll.filter(a => a.session_id === s.id && !a.deleted_at) : [];
      const n = k => att.filter(a => a.status === k).length, lates = att.filter(a => a.status === "present" && a.late_min > 0).length;
      const na = k => ans.filter(a => a.answer === k).length;
      const bits = [];
      if (att.length) bits.push(h("span", { class: "pill ok" }, n("present") + " présents" + (lates ? " (" + lates + " en retard)" : "")), n("absent") ? h("span", { class: "pill bad" }, n("absent") + " absents") : null, n("blesse") ? h("span", { class: "pill warn" }, n("blesse") + " blessés") : null);
      else if (past) bits.push(h("span", { class: "pill warn" }, "Appel à faire"));
      if (ans.length) bits.push(h("span", { class: "pill" }, "Réponses : " + na("present") + " ok, " + na("retard") + " retard, " + na("peut_etre") + " peut-être, " + na("absent") + " non"));
      const bl = s && (c.bySession[s.id] || []).length;
      return h("div", { class: "item", style: "display:block" },
        h("div", { class: "row" }, h("strong", {}, K().hm(it.start) + " · " + c.info[it.ts].team.name + (s && s.title ? " — " + s.title : "")), s ? statusChip(s) : h("span", { class: "pill" }, "Pas encore de page")),
        h("div", { class: "chips", style: "margin:6px 0" }, bits.flat().filter(Boolean), bl ? h("span", { class: "pill" }, bl + " bloc" + (bl > 1 ? "s" : "")) : null),
        h("div", { class: "btns wrap" },
          h("button", { class: "small", onclick: async () => { const x = await ensure(it); U().setView({ name: "session", id: x.id }); } }, Icon("check", 16), "Présences, retards, constat"),
          h("button", { class: "small ghost", onclick: () => shareLink(it) }, Icon("upload", 16), s && s.poll_token ? "Renvoyer le lien" : "Lien de présence")));
    };
    const matchRow = e => h("button", { class: "item btnitem", onclick: () => U().setView({ name: "match", id: e.id }) },
      h("div", { style: "flex:1;text-align:left" }, h("strong", {}, K().hm(e.starts_at) + " · " + c.info[e.team_season_id].team.name + " — " + (e.opponent || "Match")), h("div", { class: "sub" }, e.status === "joue" || e.score_us != null ? "Score : " + e.score_us + "-" + e.score_them : "Match")), h("span", { class: "pill" }, "Match"));
    const addTraining = async i => {
      const tsSel = h("select", {}, c.teams.map(x => h("option", { value: x.ts.id }, x.team.name))), time = h("input", { type: "time", value: "18:00" });
      window.Modal.open({ title: "Ajouter un entraînement le " + DOW[i + 1].toLowerCase() + " " + days[i].getDate(), body: h("div", {}, U().field("Équipe", tsSel), U().field("Heure", time)),
        actions: [{ label: "Annuler", close: true }, { label: "Créer", primary: true, close: true, onclick: async () => { const x = await ensure({ ts: tsSel.value, start: at(days[i], time.value || "18:00") }); U().setView({ name: "session", id: x.id }); } }] });
    };
    const fmt = d => d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const noSlots = c.teams.every(t => !slots[t.ts.id].length);
    return [
      h("div", { class: "row" }, h("h2", {}, "Carnet d'entraînement"),
        h("div", { class: "btns" }, h("button", { class: "ghost", onclick: () => slotsModal(c, rerender) }, "Créneaux"), h("button", { onclick: () => U().setView({ name: "sessionForm" }) }, Icon("plus", 18), "Nouvelle séance"))),
      tabs("week"),
      h("div", { class: "chips filter" }, c.teams.map(x => h("button", { class: "chip" + (state.filter.includes(x.ts.id) ? " on" : ""), onclick: () => { state.filter = state.filter.includes(x.ts.id) ? state.filter.filter(i => i !== x.ts.id) : [...state.filter, x.ts.id]; rerender(); } }, x.team.name))),
      h("div", { class: "row" }, h("button", { class: "small ghost", onclick: () => { state.wk--; rerender(); } }, Icon("chevL", 16), "Précédente"),
        h("strong", {}, "Semaine du " + fmt(days[0]) + " au " + fmt(days[6])), h("div", { class: "btns" }, state.wk ? h("button", { class: "small ghost", onclick: () => { state.wk = 0; rerender(); } }, "Aujourd'hui") : null,
        h("button", { class: "small ghost", onclick: () => { state.wk++; rerender(); } }, "Suivante"))),
      noSlots ? h("section", { class: "card" }, h("p", { class: "sub" }, "Pour voir tes entraînements chaque semaine, indique les jours et heures de tes équipes."), h("button", { class: "small", onclick: () => slotsModal(c, rerender) }, "Régler les créneaux")) : null,
      days.map((d, i) => { const its = i < 5 ? dayItems(i) : dayItems(i), ms = evs.filter(e => e.kind === "match" && K().dkey(e.starts_at) === keys[i]).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
        const today = keys[i] === K().todayKey();
        return h("section", { class: "wkday", style: today ? "border-left:3px solid var(--green);padding-left:10px" : "" },
          h("div", { class: "row" }, h("h3", {}, DOW[i + 1] + " " + d.getDate() + (today ? " · aujourd'hui" : "")), h("button", { class: "small ghost", onclick: () => addTraining(i) }, Icon("plus", 14), "Entraînement")),
          its.length || ms.length ? [its.map(card), ms.map(matchRow)] : h("p", { class: "sub" }, i >= 5 ? "Pas de match." : "Pas d'entraînement prévu."));
      })
    ].flat(Infinity).filter(Boolean);
  }

  Object.assign(window.Views, { carnet: carnetView, session: sessionView, sessionForm, library: libraryView, exerciseForm });
})();
