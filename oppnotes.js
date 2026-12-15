// Notes sur l'adversaire pendant le match : joueurs (fautes, étiquettes), points forts / faibles, note libre.
// Stockées dans events.opp_notes ; reprises au match suivant contre le même club.
(function () {
  const DB = window.DB, U = () => window.UI, h = (...a) => U().h(...a);
  const PTAGS = ["Dangereux", "Tireur 3 pts", "Fort au rebond", "Va au contact", "Gaucher", "Rapide", "Mauvais lanceur"];
  const STRONG = ["Contre-attaque", "Raquette", "Tirs extérieurs", "Pression tout terrain", "Rebond offensif", "Défense de zone"];
  const WEAK = ["Lancers francs", "Face à la zone", "Repli défensif", "Rebond", "Adresse extérieure", "Jeu sans ballon"];
  const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const key = s => norm(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length > 3 && !/^(basket|club|union|amicale|association|bbc|asso)$/.test(w))[0] || "";
  const blank = () => ({ players: [], strong: [], weak: [], note: "" });
  const size = n => n ? (n.players || []).length + (n.strong || []).length + (n.weak || []).length + (n.note ? 1 : 0) : 0;
  const lbl = p => (p.num ? "n° " + p.num : "joueur") + (p.note ? " · " + p.note : "");

  async function previous(e) {
    const k = key(e.opponent); if (!k) return null;
    const list = (await DB.live("events")).filter(x => x.id !== e.id && x.kind === "match" && !x.deleted_at && x.team_season_id === e.team_season_id && x.opp_notes && size(x.opp_notes) && key(x.opponent) === k)
      .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
    return list[0] || null;
  }

  async function open(e0, after) {
    const e = await DB.get("events", e0.id); let N = e.opp_notes ? JSON.parse(JSON.stringify(e.opp_notes)) : blank();
    N.players = N.players || []; N.strong = N.strong || []; N.weak = N.weak || [];
    const prev = await previous(e);
    let t = null; const save = () => { clearTimeout(t); t = setTimeout(async () => { const cur = await DB.get("events", e.id); cur.opp_notes = size(N) ? N : null; await DB.save("events", cur); if (after) after(size(N)); }, 350); };
    const body = h("div", { class: "oppn" });
    const toggle = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); };
    const chip = (on, text, fn, bad) => h("button", { type: "button", class: "chip" + (on ? " on" : "") + (bad && on ? " bad" : ""), onclick: () => { fn(); save(); draw(); } }, text);
    const draw = () => {
      const newNum = h("input", { class: "on-num", inputmode: "numeric", maxlength: 2, placeholder: "N°" }), newNote = h("input", { placeholder: "Note : meneur gaucher, pivot…" });
      const add = () => { if (!newNum.value.trim() && !newNote.value.trim()) return; N.players.push({ id: DB.uuid(), num: newNum.value.trim(), note: newNote.value.trim(), fouls: 0, tags: [] }); save(); draw(); };
      newNote.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); add(); } });
      const extra = (arr, ph) => { const i = h("input", { placeholder: ph }); i.addEventListener("keydown", ev => { if (ev.key === "Enter" && i.value.trim()) { ev.preventDefault(); arr.push(i.value.trim()); save(); draw(); } }); return i; };
      const note = h("textarea", { rows: 3, placeholder: "Note libre : sorties de temps mort, systèmes, arbitrage…" }, N.note || ""); note.addEventListener("input", () => { N.note = note.value; save(); });
      body.replaceChildren(...[
        prev && !size(N) ? h("div", { class: "card" }, h("p", { class: "sub" }, "Notes du match précédent contre " + e.opponent + " (" + new Date(prev.starts_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + ") : " + (prev.opp_notes.players || []).length + " joueur(s), " + (prev.opp_notes.strong || []).length + " point(s) fort(s), " + (prev.opp_notes.weak || []).length + " point(s) faible(s)."),
          h("button", { type: "button", class: "small", onclick: () => { const p = JSON.parse(JSON.stringify(prev.opp_notes)); p.players = (p.players || []).map(x => ({ ...x, id: DB.uuid(), fouls: 0 })); N = { ...blank(), ...p }; save(); draw(); } }, "Reprendre ces notes")) : null,
        h("h4", {}, "Joueurs adverses"),
        N.players.map(p => h("div", { class: "on-pl" },
          h("div", { class: "on-top" }, h("span", { class: "num" }, p.num || "?"), h("span", { class: "on-nm" }, p.note || "Joueur adverse"),
            h("div", { class: "on-f" }, [1, 2, 3, 4, 5].map(k => h("button", { type: "button", class: "dot" + (p.fouls >= k ? " f" : ""), "aria-label": k + " faute" + (k > 1 ? "s" : ""), onclick: () => { p.fouls = p.fouls === k ? k - 1 : k; save(); draw(); } })), h("button", { type: "button", class: "small", onclick: () => { p.fouls = Math.min(5, (p.fouls || 0) + 1); save(); draw(); } }, "+1 faute")),
            h("button", { type: "button", class: "small ghost danger icononly", "aria-label": "Retirer ce joueur", onclick: () => { N.players = N.players.filter(x => x !== p); save(); draw(); } }, Icon("trash", 16))),
          p.fouls >= 4 ? h("p", { class: "on-alert" }, p.fouls >= 5 ? "5 fautes : il doit sortir." : "4 fautes : attention, une de plus et il sort.") : null,
          h("div", {}, PTAGS.map(g => chip(p.tags.includes(g), g, () => toggle(p.tags, g), g === "Dangereux"))))),
        h("div", { class: "on-add" }, newNum, newNote, h("button", { type: "button", class: "small", onclick: add }, Icon("plus", 16), "Ajouter")),
        h("h4", {}, "Points forts de l'équipe"), h("div", {}, [...STRONG, ...N.strong.filter(x => !STRONG.includes(x))].map(g => chip(N.strong.includes(g), g, () => toggle(N.strong, g))), extra(N.strong, "+ autre point fort (Entrée)")),
        h("h4", {}, "Points faibles de l'équipe"), h("div", {}, [...WEAK, ...N.weak.filter(x => !WEAK.includes(x))].map(g => chip(N.weak.includes(g), g, () => toggle(N.weak, g), true)), extra(N.weak, "+ autre point faible (Entrée)")),
        note].flat(Infinity).filter(x => x != null && x !== false));
    };
    draw();
    window.Modal.open({ title: "Notes sur " + (e.opponent || "l'adversaire"), body, actions: [{ label: "Fermer", primary: true, onclick: async () => { clearTimeout(t); const cur = await DB.get("events", e.id); cur.opp_notes = size(N) ? N : null; await DB.save("events", cur); if (after) after(size(N)); } }] });
  }

  // résumé en lecture (bilan, fiche de la rencontre)
  function card(e, rerender) {
    const N = e.opp_notes; if (!size(N)) return null;
    return h("section", { class: "card" }, h("div", { class: "row" }, h("h3", { class: "tight" }, "Notes sur l'adversaire"), h("button", { class: "small ghost", onclick: () => open(e, rerender) }, "Modifier")),
      (N.players || []).map(p => h("p", {}, h("b", {}, lbl(p)), p.fouls ? " · " + p.fouls + " faute" + (p.fouls > 1 ? "s" : "") : "", (p.tags || []).length ? " · " + p.tags.join(", ") : "")),
      (N.strong || []).length ? h("p", {}, h("b", {}, "Points forts : "), N.strong.join(", ")) : null,
      (N.weak || []).length ? h("p", {}, h("b", {}, "Points faibles : "), N.weak.join(", ")) : null,
      N.note ? h("p", { class: "sub" }, N.note) : null);
  }
  window.OppNotes = { open, card, size };
})();
