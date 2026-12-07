// Import du classement et des résultats par copier-coller depuis la page de la poule (FFBB), avec validation avant application.
(function () {
  const h = (...a) => window.UI.h(...a), U = () => window.UI;
  const clean = s => String(s || "").replace(/\s+/g, " ").replace(/^[\s.\-–—:]+|[\s.\-–—:]+$/g, "").trim();
  const DATE = /^(?:(?:lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?\s+)?\d{1,2}(?:[\/. ]\s?(?:\d{1,2}|[a-zéûà]{3,9}\.?))(?:[\/. ]\s?\d{2,4})?\s*(?:[-,à]?\s*\d{1,2}\s?[h:]\s?\d{2})?\s+/i;

  function parseText(text) {
    const results = [], rows = [];
    for (let raw of String(text || "").split(/\r?\n/)) {
      let l = raw.replace(/\t+/g, "  ").trim(); if (!l) continue;
      // résultat : « EQUIPE A  65 - 58  EQUIPE B » (avec date facultative devant)
      const m = l.replace(DATE, "").match(/^(.*?[A-Za-zÀ-ÿ].*?)\s+(\d{1,3})\s*[-–—:]\s*(\d{1,3})\s+(.*?[A-Za-zÀ-ÿ].*)$/);
      if (m) {
        const dm = l.match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);
        const forf = /forfait|\bF{1,2}G?\b/i.test(l) ;
        results.push({ home: clean(m[1].replace(/forfait/ig, "")), away: clean(m[4].replace(/forfait/ig, "")), hs: +m[2], as: +m[3], forfait: forf, date: dm ? dm[3].padStart(4, "20") + "-" + dm[2].padStart(2, "0") + "-" + dm[1].padStart(2, "0") : null, raw: l });
        continue;
      }
      // classement : « 1  NOM  24  12  10  2 … »
      const c = l.match(/^(\d{1,2})[.)\s]+(.*?[A-Za-zÀ-ÿ][^\d]*?)\s+(-?\d+(?:[\s/]+-?\d+){3,})\s*$/);
      if (c) {
        const n = c[3].split(/[\s/]+/).map(Number);
        rows.push({ rank: +c[1], name: clean(c[2]), pts: n[0], played: n[1], won: n[2], lost: n[3], pf: n.length === 8 ? n[5] : null, pa: n.length === 8 ? n[6] : null });
      }
    }
    rows.sort((a, b) => a.rank - b.rank);
    return { results, rows: rows.length >= 3 ? rows : [] };
  }

  async function open(ts, team, rerender) {
    const ta = h("textarea", { rows: 10, class: "nospell", placeholder: "Colle ici le texte copié depuis la page de la poule sur la FFBB (classement et/ou résultats)." });
    window.Modal.open({ title: "Importer depuis la FFBB", body: h("div", {}, h("p", { class: "sub" }, "Sur la page de ta poule (site ou appli FFBB), sélectionne le classement et/ou les résultats, copie, puis colle ici. Tu vérifies avant que j'applique quoi que ce soit."), ta),
      actions: [{ label: "Annuler", close: true }, { label: "Analyser", primary: true, onclick: async () => { if (!ta.value.trim()) { U().toast("Colle d'abord le texte."); return false; } setTimeout(() => preview(ts, team, parseText(ta.value), rerender), 220); } }] });
  }

  async function preview(ts, team, P, rerender) {
    const S = window.Standings, me = S.meOf(ts, team), events = (await DB.live("events")).filter(e => window.Comp ? window.Comp.inUnit(e, ts) : e.team_season_id === ts.id);
    const played = P.results.map(r => ({ ...r, played: true }));
    const pend = me ? S.pending(played, events, me) : [];
    const matched = new Set(pend.map(p => p.m));
    const chkRows = h("input", { type: "checkbox", checked: true, id: "imprk" });
    const boxes = pend.map(p => ({ p, c: h("input", { type: "checkbox", checked: true }) }));
    const none = !P.rows.length && !P.results.length;
    const body = h("div", {},
      none ? h("p", {}, "Je n'ai rien reconnu dans ce texte. Un classement ressemble à « 1  NOM D'ÉQUIPE  24  12  10  2 », un résultat à « ÉQUIPE A  65 - 58  ÉQUIPE B ». Envoie-moi un exemple de ce que tu copies et j'adapte la lecture.") : null,
      P.rows.length ? h("section", { class: "subcard" }, h("label", { class: "check", for: "imprk" }, chkRows, "Mettre à jour le classement (" + P.rows.length + " équipes)"),
        h("p", { class: "sub" }, "Vérifie les colonnes lues : rang · équipe · points · matchs joués · victoires · défaites."),
        h("div", { class: "tbl" }, h("table", { class: "stats" }, h("tbody", {}, P.rows.slice(0, 14).map(r => h("tr", {}, h("td", {}, r.rank), h("td", {}, r.name), h("td", { class: "r" }, r.pts), h("td", { class: "r" }, r.played), h("td", { class: "r" }, r.won), h("td", { class: "r" }, r.lost))))))) : null,
      P.results.length ? h("section", { class: "subcard" }, h("strong", {}, "Résultats pour tes matchs sans score (" + pend.length + ")"),
        pend.length ? boxes.map(({ p, c }) => h("label", { class: "check", style: "display:flex;gap:8px;margin:8px 0" }, c, h("span", {}, p.e.opponent + " : " + p.us + " – " + p.them + (p.m.forfait ? " (forfait)" : "")))) : h("p", { class: "sub" }, me ? "Aucun de ces résultats ne correspond à un de tes matchs sans score." : "Renseigne d'abord « Nom de ton équipe dans le classement » pour que je reconnaisse tes matchs."),
        P.results.length - matched.size > 0 ? h("p", { class: "sub" }, (P.results.length - matched.size) + " autre(s) résultat(s) lu(s) ne concernent pas tes matchs : ignorés.") : null) : null);
    window.Modal.open({ title: "Vérifier avant d'appliquer", body, actions: [{ label: "Annuler", close: true }, { label: "Appliquer", primary: true, disabled: none, onclick: async () => {
      let n = 0, r = 0; S.mute(1); setTimeout(() => S.mute(-1), 2500);
      if (P.rows.length && chkRows.checked) {
        const old = await S.stored(ts);
        await DB.setMeta("standings_" + ts.id, { ...old, rows: P.rows, rank: S.summary(P.rows, me), at: new Date().toISOString(), lastErr: null }); r = P.rows.length;
      }
      for (const { p, c } of boxes) if (c.checked) {
        const e = await DB.get("events", p.e.id); if (!e || e.score_us != null) continue;
        e.score_us = p.us; e.score_them = p.them; e.status = "joue";
        if (p.m.forfait) e.forfait = p.us > p.them ? "adverse" : "nous";
        await DB.save("events", e); n++;
      }
      U().toast([r ? "Classement mis à jour" : null, n ? n + " score(s) reporté(s)" : null].filter(Boolean).join(" · ") || "Rien à appliquer."); rerender && rerender();
    } }] });
  }
  window.FfbbImport = { open, parseText };
})();
