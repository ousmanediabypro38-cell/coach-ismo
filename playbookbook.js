// Livre de playbook : un document propre par équipe (couverture, sommaire, systèmes, schémas) à enregistrer en PDF et envoyer aux joueurs.
(function () {
  const DB = window.DB, U = () => window.UI, h = (...a) => U().h(...a);
  const CAT = { attaque: "Attaque", defense: "Défense", touche: "Touches et remises en jeu", situation: "Situations spéciales", lexique: "Lexique" };
  const ST = { a_installer: "À installer", en_cours: "En cours", installe: "Installé" };
  const FIELDS = [["summary", "En bref"], ["principles", "Principes"], ["technical", "Axes techniques"], ["variants", "Variantes et évolutions"]];
  const O = { diag: true, videos: true, variants: true, status: false, off: {}, cover: "" };   // off : fiches décochées
  const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const filled = e => FIELDS.some(([k]) => e[k] && e[k].trim()) || (e.videos || "").trim();

  async function view(v) {
    const teams = await U().loadTeams(), ts = v.ts || (window.PlaybookState && window.PlaybookState.ts);
    const cur = teams.find(x => x.ts.id === ts) || teams[0];
    if (!cur) { U().setView({ name: "playbook" }); return []; }
    const rerender = () => U().setView({ name: "playBook", ts: cur.ts.id });
    const [all0, dgs0] = await Promise.all([DB.live("playbook_entries"), DB.live("playbook_diagrams")]);
    const all = all0.filter(e => e.team_season_id === cur.ts.id && !e.deleted_at)
      .sort((a, b) => Object.keys(CAT).indexOf(a.category) - Object.keys(CAT).indexOf(b.category) || (a.position || 0) - (b.position || 0) || a.title.localeCompare(b.title));
    const dg = id => dgs0.filter(d => d.entry_id === id && !d.deleted_at).sort((a, b) => (a.position || 0) - (b.position || 0) || (a.created_at || "").localeCompare(b.created_at || ""));
    const picked = e => !O.off[e.id] && (filled(e) || dg(e.id).length);
    const list = all.filter(picked), cats = Object.keys(CAT).filter(k => list.some(e => e.category === k));
    const logo = window.LogoUtil ? LogoUtil.img(LogoUtil.teamLogoSrc(cur.team), "blogo") : null;

    const chk = (l, get, set) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: !!get(), onchange: ev => { set(ev.target.checked); rerender(); } }), l);
    const cover = h("input", { value: O.cover, placeholder: "ex. Saison 2026-27 · document réservé à l'équipe" });
    cover.addEventListener("input", () => { O.cover = cover.value; const el = document.querySelector(".bk-mention"); if (el) el.textContent = cover.value; });
    const sec = k => all.filter(e => e.category === k);

    const text = t => h("div", { class: "ptext bk-t" }, t.trim());
    const entry = e => {
      const ds = O.diag ? dg(e.id).filter(d => d.data && d.data.items && d.data.items.length) : [];
      return h("section", { class: "bk-e" },
        h("h3", {}, e.title, e.call_name ? h("span", { class: "bk-call" }, "« " + e.call_name + " »") : null, O.status && e.category !== "lexique" ? h("span", { class: "bk-st" }, ST[e.status || "a_installer"]) : null),
        FIELDS.filter(([k]) => e[k] && e[k].trim() && (O.variants || k !== "variants")).map(([k, l]) => h("div", { class: "bk-f" }, k === "summary" ? null : h("h4", {}, l), text(e[k]))),
        O.videos && (e.videos || "").trim() ? h("div", { class: "bk-f" }, h("h4", {}, "Vidéos et liens"), text(e.videos)) : null,
        ds.length ? h("div", { class: "bk-ds" }, ds.map(d => h("figure", { class: "bk-d" }, window.DiagramUtil.render(d.data, { label: d.title || "Schéma" }),
          h("figcaption", {}, h("b", {}, d.title || "Schéma"), d.note ? h("span", {}, d.note) : null)))) : null);
    };

    return [
      h("div", { class: "noprint" },
        h("button", { class: "small ghost back", onclick: () => U().setView({ name: "playbook" }) }, Icon("chevL", 18), "Playbook"),
        h("h2", {}, "Livre de playbook"),
        h("p", { class: "sub" }, "Un livret propre pour " + cur.team.name + " : couverture, sommaire, systèmes et schémas. Enregistre-le en PDF, puis envoie-le aux joueurs (WhatsApp, mail…)."),
        teams.length > 1 ? h("div", { class: "chips filter" }, teams.map(x => h("button", { class: "chip" + (x.ts.id === cur.ts.id ? " on" : ""), onclick: () => { O.off = {}; U().setView({ name: "playBook", ts: x.ts.id }); } }, x.team.name))) : h("p", { class: "sub" }, "Équipe : " + cur.team.name),
        h("section", { class: "card" },
          h("div", { class: "pdfopts" },
            chk("Schémas", () => O.diag, on => { O.diag = on; }), chk("Variantes", () => O.variants, on => { O.variants = on; }),
            chk("Vidéos et liens", () => O.videos, on => { O.videos = on; }), chk("Afficher le statut (installé, en cours…)", () => O.status, on => { O.status = on; })),
          U().field("Mention sur la couverture (facultatif)", cover)),
        h("section", { class: "card" },
          h("div", { class: "row tight" }, h("h3", { class: "tight" }, "Les systèmes du livre : " + list.length + " sur " + all.length),
            h("div", { class: "btns wrap" },
              h("button", { class: "small ghost", onclick: () => { O.off = {}; rerender(); } }, "Tout cocher"),
              h("button", { class: "small ghost", onclick: () => { all.forEach(e => O.off[e.id] = true); rerender(); } }, "Tout décocher"),
              h("button", { class: "small ghost", onclick: () => { all.forEach(e => { if (e.status === "installe" || e.category === "lexique") delete O.off[e.id]; else O.off[e.id] = true; }); rerender(); } }, "Seulement les installés"))),
          all.length ? Object.keys(CAT).filter(k => sec(k).length).map(k => h("div", { class: "bk-pick" },
            h("div", { class: "row tight" }, h("strong", {}, CAT[k] + " (" + sec(k).filter(picked).length + "/" + sec(k).length + ")"),
              h("div", { class: "btns" }, h("button", { class: "small ghost", onclick: () => { sec(k).forEach(e => delete O.off[e.id]); rerender(); } }, "Tout"),
                h("button", { class: "small ghost", onclick: () => { sec(k).forEach(e => O.off[e.id] = true); rerender(); } }, "Aucun"))),
            sec(k).map(e => { const nd = dg(e.id).length, empty = !(filled(e) || nd);
              return h("label", { class: "check bk-row" }, h("input", { type: "checkbox", disabled: empty, checked: !empty && !O.off[e.id], onchange: ev => { if (ev.target.checked) delete O.off[e.id]; else O.off[e.id] = true; rerender(); } }),
                h("span", {}, e.title, e.call_name ? " « " + e.call_name + " »" : "", h("small", { class: "sub" }, "  " + (empty ? "fiche vide" : (e.category !== "lexique" ? ST[e.status || "a_installer"] : "") + (nd ? " · " + nd + " schéma" + (nd > 1 ? "s" : "") : "")))));
            }))) : h("p", { class: "sub" }, "Aucune fiche pour cette équipe : choisis une autre équipe ci-dessus ou écris des fiches dans le playbook.")),
        h("div", { class: "btns" }, h("button", { onclick: () => list.length ? window.print() : U().toast("Rien à mettre dans le livre : coche au moins une catégorie.") }, Icon("copy", 18), "Imprimer / Enregistrer en PDF")),
        h("p", { class: "sub" }, "Dans la fenêtre d'impression, choisis « Enregistrer au format PDF » comme imprimante. Le PDF se partage ensuite comme n'importe quel fichier.")),
      h("article", { class: "paper bk" },
        h("div", { class: "bk-cover" }, logo, h("h1", {}, "Playbook"), h("div", { class: "bk-team" }, cur.team.name), h("div", { class: "psub" }, cur.season.label),
          h("div", { class: "psub bk-mention" }, O.cover)),
        h("div", { class: "bk-toc" }, h("h2", {}, "Sommaire"),
          cats.map(k => h("div", { class: "bk-tc" }, h("h3", {}, CAT[k]), h("ul", {}, list.filter(e => e.category === k).map(e => h("li", {}, e.title, e.call_name ? h("span", { class: "psub" }, "  « " + e.call_name + " »") : null)))))),
        cats.map(k => h("div", { class: "bk-cat" }, h("h2", { class: "bk-ch" }, CAT[k]), list.filter(e => e.category === k).map(entry))),
        !list.length ? h("p", { class: "psub" }, "Aucune fiche à afficher.") : null,
        h("footer", { class: "pfoot" }, cur.team.name + " · Playbook · " + cur.season.label))
    ];
  }
  Object.assign(window.Views, { playBook: view });
})();
