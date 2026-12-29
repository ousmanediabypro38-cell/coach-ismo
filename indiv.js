// Entraînements individuels : calendrier à part (vue semaine) et formulaire de séance.
(function () {
  const DB = window.DB, U = () => window.UI;
  const h = (...a) => U().h(...a);
  const DOW = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const ST = { prevue: "Prévue", fait: "Faite", annule: "Annulée" };
  const DURS = [30, 45, 60, 75, 90, 105, 120, 150, 180];
  const pad = n => String(n).padStart(2, "0");
  const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const mondayOf = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const hm = iso => { const d = new Date(iso); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const endHm = (iso, min) => hm(new Date(new Date(iso).getTime() + (min || 60) * 60000).toISOString());
  const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });
  const longFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  const plural = (n, w) => n + " " + w + (n > 1 ? "s" : "");
  const alive = r => !r.deleted_at;
  let draft = null;   // brouillon du formulaire : survit à un rafraîchissement de l'écran (synchro, ajout d'une joueuse extérieure…)

  // ---------- semaine ----------
  async function view(v) {
    const wk = v.wk ? parseKey(v.wk) : mondayOf(new Date());
    const [rows, pl] = await Promise.all([DB.live("indiv_sessions"), DB.live("players")]);
    const P = Object.fromEntries(pl.map(p => [p.id, p]));
    const days = [...Array(7)].map((_, i) => addDays(wk, i)), keys = days.map(dkey), today = dkey(new Date());
    const week = rows.filter(alive).filter(r => keys.includes(dkey(new Date(r.starts_at)))).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const go = d => U().setView({ name: "indiv", wk: dkey(d) });
    const names = r => (r.player_ids || []).map(id => P[id] ? P[id].first_name : "?");
    const shown = r => { const n = names(r); return n.length > 6 ? n.slice(0, 5).join(", ") + " +" + (n.length - 5) : n.join(", "); };
    const card = r => h("div", { class: "indcard" + (r.status === "fait" ? " fait" : r.status === "annule" ? " ann" : ""), role: "button", tabindex: "0",
      onclick: () => U().setView({ name: "indivForm", id: r.id, wk: dkey(wk) }) },
      h("div", { class: "t" }, hm(r.starts_at) + "–" + endHm(r.starts_at, r.duration_min)),
      h("div", { class: "n" }, shown(r) || "Aucune joueuse"),
      h("div", { class: "m" }, [r.venue, r.theme].filter(Boolean).join(" · ")));
    const live = week.filter(r => r.status !== "annule");
    const uniq = new Set(live.flatMap(r => r.player_ids || []));
    return [
      h("div", { class: "row" }, h("div", {}, h("h2", {}, "Entraînements indiv"),
        h("p", { class: "sub" }, "Semaine du " + dayFmt.format(wk) + " au " + dayFmt.format(addDays(wk, 6)) + " · " + plural(live.length, "séance") + " · " + plural(uniq.size, "joueuse"))),
        h("div", { class: "btns wrap" },
          h("button", { class: "small ghost", onclick: () => go(addDays(wk, -7)) }, "‹ Semaine précédente"),
          h("button", { class: "small ghost", onclick: () => go(mondayOf(new Date())) }, "Cette semaine"),
          h("button", { class: "small ghost", onclick: () => go(addDays(wk, 7)) }, "Semaine suivante ›"),
          h("button", { onclick: () => U().setView({ name: "indivForm", date: keys.includes(today) ? today : keys[0], wk: dkey(wk) }) }, Icon("plus", 18), "Séance indiv"))),
      h("div", { class: "indwk" }, days.map((d, i) => {
        const k = keys[i], list = week.filter(r => dkey(new Date(r.starts_at)) === k);
        return h("div", { class: "inddy" + (k === today ? " today" : "") },
          h("div", { class: "inddh" }, h("span", {}, DOW[i]), h("b", {}, String(d.getDate())),
            h("button", { class: "small ghost icononly", "aria-label": "Ajouter ce jour-là", onclick: () => U().setView({ name: "indivForm", date: k, wk: dkey(wk) }) }, Icon("plus", 14))),
          list.map(card));
      })),
      !week.length ? h("p", { class: "sub" }, "Aucune séance cette semaine. Touche « + » sur un jour pour en ajouter une.") : null,
      h("p", { class: "sub" }, "Un calendrier à part : tu n'y vois que tes séances individuelles, sans les matchs ni les entraînements d'équipe."),
    ];
  }

  // ---------- formulaire ----------
  async function form(v) {
    const old = v.id ? await DB.get("indiv_sessions", v.id) : null;
    const base = old ? new Date(old.starts_at) : v.date ? parseKey(v.date) : new Date();
    const wkKey = v.wk || dkey(mondayOf(base));
    const key = v.id || "new:" + (v.date || ""), D = draft && draft.key === key && Date.now() - draft.ts < 15 * 60000 ? draft : null;
    const back = (k) => { draft = null; U().setView({ name: "indiv", wk: k || wkKey }); };
    if (v.id && (!old || old.deleted_at)) { back(); return []; }
    const [pl, mem, teams, rows] = await Promise.all([DB.live("players"), DB.live("memberships"), U().loadTeams(), DB.live("indiv_sessions")]);
    const P = Object.fromEntries(pl.map(p => [p.id, p]));
    let ids = D ? [...D.ids] : old ? [...(old.player_ids || [])] : [];
    const label = p => p.first_name + (p.last_name ? " " + p.last_name : "");

    // joueuses : chips + choix dans mes équipes + joueuse extérieure
    const chips = h("div", {}), count = h("div", { class: "fl sub" });
    const draw = () => {
      if (typeof keep === "function") keep();
      count.textContent = "Joueuses (" + ids.length + ")";
      chips.replaceChildren(...ids.map(id => { const p = P[id]; return h("span", { class: "indchip" + (p && p.guest ? " ext" : ""), role: "button", tabindex: "0", title: "Retirer",
        onclick: () => { ids = ids.filter(x => x !== id); draw(); } }, (p ? label(p) + (p.guest && p.guest_club ? " · " + p.guest_club : "") : "?") + " ✕"); }));
    };
    const inTeams = new Set(); const groups = [];
    teams.forEach(t => { const ps = mem.filter(m => m.team_season_id === t.ts.id && !m.deleted_at && P[m.player_id] && !P[m.player_id].guest && !P[m.player_id].deleted_at && !window.Memorial.gone(P[m.player_id]))
        .map(m => P[m.player_id]).sort((a, b) => a.first_name.localeCompare(b.first_name));
      if (ps.length) groups.push([t.team.name, ps]); ps.forEach(p => inTeams.add(p.id)); });
    const guests = pl.filter(p => p.guest && !p.deleted_at).sort((a, b) => a.first_name.localeCompare(b.first_name));
    const pick = h("select", {}, h("option", { value: "" }, "+ Une joueuse de mes équipes"),
      groups.map(([n, ps]) => h("optgroup", { label: n }, ps.map(p => h("option", { value: p.id }, label(p))))),
      guests.length ? h("optgroup", { label: "Joueuses extérieures déjà ajoutées" }, guests.map(p => h("option", { value: p.id }, label(p) + (p.guest_club ? " · " + p.guest_club : "")))) : null);
    pick.addEventListener("change", () => { if (pick.value && !ids.includes(pick.value)) { ids.push(pick.value); draw(); } pick.value = ""; });
    const fn = h("input", { placeholder: "Prénom" }), club = h("input", { placeholder: "Club (facultatif)" });
    const addExt = async () => {
      const name = fn.value.trim(); if (!name) { U().toast("Écris au moins un prénom."); return; }
      const w = name.split(" "), first = w[0], last = w.slice(1).join(" ") || null, cl = club.value.trim() || null;
      let p = pl.find(x => x.guest && !x.deleted_at && x.first_name.toLowerCase() === first.toLowerCase() && (x.last_name || null) === last && (x.guest_club || null) === cl);
      if (!p) { p = await DB.save("players", { first_name: first, last_name: last, guest: true, guest_club: cl, aliases: [] }); P[p.id] = p; }
      if (!ids.includes(p.id)) ids.push(p.id);
      fn.value = ""; club.value = ""; draw();
    };

    const dIn = h("input", { type: "date", value: D ? D.d : dkey(base) });
    const tIn = h("input", { type: "time", value: D ? D.t : old ? hm(old.starts_at) : "10:00" });
    const curDur = D ? +D.dur : old ? old.duration_min : 90;
    const durs = [...new Set([...DURS, curDur])].sort((a, b) => a - b);
    const dur = h("select", {}, durs.map(m => h("option", { value: m, selected: m === curDur }, m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + pad(m % 60) : "") : m + " min")));
    const uniqs = k => [...new Set(rows.filter(alive).map(r => r[k]).filter(Boolean))].sort();
    const venue = h("input", { list: "ind-venues", placeholder: "ex. Gymnase Eybens", value: D ? D.venue : old && old.venue || "" });
    const theme = h("input", { list: "ind-themes", placeholder: "ex. Tir après dribble", value: D ? D.theme : old && old.theme || "" });
    const notes = h("textarea", { rows: 3, placeholder: "Contenu de la séance, points à travailler…" }, D ? D.notes : old && old.notes || "");
    const stNow = D ? D.status : old ? old.status : "prevue";
    const status = h("select", {}, Object.entries(ST).map(([k, l]) => h("option", { value: k, selected: stNow === k }, l)));
    const remind = h("input", { type: "checkbox", checked: D ? D.remind : old ? old.remind !== false : true });
    var keep = () => { draft = { key, ts: Date.now(), ids: [...ids], d: dIn.value, t: tIn.value, dur: dur.value, venue: venue.value, theme: theme.value, notes: notes.value, status: status.value, remind: remind.checked }; };
    [dIn, tIn, dur, venue, theme, notes, status, remind].forEach(x => { x.addEventListener("input", keep); x.addEventListener("change", keep); });
    draw();

    const read = () => {
      if (!ids.length) { U().toast("Ajoute au moins une joueuse."); return null; }
      if (!dIn.value || !tIn.value) { U().toast("Choisis le jour et l'heure."); return null; }
      return { starts_at: new Date(dIn.value + "T" + tIn.value + ":00").toISOString(), duration_min: +dur.value, venue: venue.value.trim() || null, theme: theme.value.trim() || null,
        notes: notes.value.trim() || null, status: status.value, remind: remind.checked, player_ids: ids };
    };
    const save = async () => { const r = read(); if (!r) return; await DB.save("indiv_sessions", { ...(old || {}), ...r }); back(dkey(mondayOf(parseKey(dIn.value)))); };
    const copy = () => {
      const d2 = h("input", { type: "date", value: dkey(addDays(parseKey(dIn.value), 7)) });
      window.Modal.open({ title: "Copier la séance", body: h("div", {}, h("p", { class: "sub" }, "Même joueuses, même lieu, même thème."), U().field("Nouvelle date", d2)), actions: [{ label: "Annuler", close: true },
        { label: "Copier", primary: true, close: true, onclick: async () => { const r = read(); if (!r || !d2.value) return; await DB.save("indiv_sessions", { ...r, status: "prevue", starts_at: new Date(d2.value + "T" + tIn.value + ":00").toISOString() }); U().toast("Séance copiée au " + longFmt.format(parseKey(d2.value)) + "."); back(dkey(mondayOf(parseKey(d2.value)))); } }] });
    };

    return [
      h("button", { class: "small ghost back", onclick: () => back() }, Icon("chevL", 18), "Entraînements indiv"),
      h("h2", {}, old ? "Séance du " + longFmt.format(base) : "Nouvelle séance indiv"),
      h("p", { class: "sub" }, "De 1 à 8 joueuses, ou plus : tu en ajoutes autant que tu veux."),
      h("section", { class: "card" }, count, chips,
        h("div", { class: "btns wrap" }, pick),
        h("div", { class: "two" }, fn, club), h("div", { class: "btns wrap" }, h("button", { class: "small ghost", onclick: addExt }, Icon("plus", 16), "Ajouter une joueuse extérieure"))),
      h("section", { class: "card" },
        h("div", { class: "two" }, U().field("Jour", dIn), U().field("Début", tIn)), U().field("Durée", dur),
        U().field("Lieu", venue), U().field("Thème", theme), U().field("Notes (facultatif)", notes), U().field("État de la séance", status),
        h("label", { class: "check" }, remind, "Me prévenir 1 h avant"),
        h("datalist", { id: "ind-venues" }, uniqs("venue").map(x => h("option", { value: x }))), h("datalist", { id: "ind-themes" }, uniqs("theme").map(x => h("option", { value: x })))),
      h("div", { class: "btns wrap" }, h("button", { onclick: save }, "Enregistrer"),
        old ? h("button", { class: "ghost", onclick: copy }, "Copier à une autre date") : null,
        old ? h("button", { class: "ghost danger", onclick: async () => { await DB.remove("indiv_sessions", old); back(); } }, "Supprimer") : null),
    ];
  }

  Object.assign(window.Views, { indiv: view, indivForm: form });
})();
