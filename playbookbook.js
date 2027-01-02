// Livre de playbook : un document propre par équipe (couverture, sommaire, systèmes, schémas) à enregistrer en PDF et envoyer aux joueurs.
(function () {
  const DB = window.DB, U = () => window.UI, h = (...a) => U().h(...a);
  const CAT = { attaque: "Attaque", defense: "Défense", touche: "Touches et remises en jeu", situation: "Situations spéciales", lexique: "Lexique" };
  const ST = { a_installer: "À installer", en_cours: "En cours", installe: "Installé" };
  const FIELDS = [["summary", "En bref"], ["principles", "Principes"], ["technical", "Axes techniques"], ["variants", "Variantes et évolutions"]];
  const O = { theme: null, num: null, tribute: null, diag: true, videos: true, variants: true, status: false, off: {}, cover: "" };   // off : fiches décochées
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
    const isDM3 = /dm3/i.test(cur.team.name);
    const cover = h("input", { value: O.cover, placeholder: "ex. Saison 2026-27 · document réservé à l'équipe" });
    cover.addEventListener("input", () => { O.cover = cover.value; const el = document.querySelector(".bk-mention"); if (el) el.textContent = cover.value; });
    const sec = k => all.filter(e => e.category === k);
    const numIn = h("input", { value: O.num != null ? O.num : isDM3 ? "11" : "", placeholder: "ex. 11" }), triIn = h("input", { value: O.tribute != null ? O.tribute : isDM3 ? "Théo Lee" : "", placeholder: "ex. Théo Lee" });
    numIn.addEventListener("change", () => { O.num = numIn.value.trim(); rerender(); }); triIn.addEventListener("change", () => { O.tribute = triIn.value.trim(); rerender(); });

    const theme = O.theme || (isDM3 ? "dark" : "light");
    const num = O.num != null ? O.num : isDM3 ? "11" : "", tribute = O.tribute != null ? O.tribute : isDM3 ? "Théo Lee" : "";
    const lines = t => (t || "").split(/\n|•/).map(x => x.replace(/^[-–—*\s]+/, "").trim()).filter(Boolean);
    const code = (e) => { const k = Object.keys(CAT).indexOf(e.category); return "ADSTL"[k] + (list.filter(x => x.category === e.category).indexOf(e) + 1); };
    const bl = t => { const l = lines(t); return l.length > 1 ? h("ul", { class: "bk-ul" }, l.map(x => h("li", {}, x))) : h("p", {}, l[0] || ""); };
    // Légende d'un schéma : une ligne = un paragraphe ; « - » = puce ; deux espaces avant « - » = sous-puce
    const longNote = n => n && (n.length > 260 || n.split(/\n/).filter(x => x.trim()).length > 3);
    const noteEl = n => {
      const ls = n.split(/\n/).filter(x => x.trim());
      if (ls.length === 1 && !/^\s*[-•–]/.test(ls[0])) return h("span", {}, ls[0].trim());
      return h("div", { class: "bk-note" }, ls.map(l => { const b = /^(\s*)[-•–]\s*(.*)$/.exec(l); return b ? h("div", { class: "bk-nb" + (b[1].length >= 2 ? " sub" : "") }, b[2]) : h("div", { class: "bk-np" }, l.trim()); }));
    };
    const entry = e => {
      const ds = O.diag ? dg(e.id).filter(d => d.data && d.data.items && d.data.items.length) : [];
      const sm = (e.summary || "").trim(), pr = (e.principles || "").trim(), te = (e.technical || "").trim(), va = O.variants ? (e.variants || "").trim() : "", vi = O.videos ? (e.videos || "").trim() : "";
      if (e.category === "lexique") return h("div", { class: "bk-lx" }, h("b", {}, e.title), h("span", {}, lines(sm || pr || te).join(" · ")));
      return h("section", { class: "bk-e" },
        h("header", { class: "bk-eh" }, h("span", { class: "bk-code" }, code(e)), h("h3", {}, e.title), e.call_name ? h("span", { class: "bk-call" }, "« " + e.call_name + " »") : null,
          O.status ? h("span", { class: "bk-st" }, ST[e.status || "a_installer"]) : null),
        sm ? h("p", { class: "bk-lead" }, sm) : null,
        pr || te ? h("div", { class: "bk-cols" + (pr && te ? "" : " one") }, pr ? h("div", {}, h("h4", {}, "Principes"), bl(pr)) : null, te ? h("div", {}, h("h4", {}, "Axes techniques"), bl(te)) : null) : null,
        va ? h("div", { class: "bk-var" }, h("h4", {}, "Variantes et évolutions"), bl(va)) : null,
        ds.length ? h("div", { class: "bk-ds" }, ds.map((d, i) => h("figure", { class: "bk-d" + (longNote(d.note) ? " long" : "") }, window.DiagramUtil.render(d.data, { label: d.title || "Schéma" }),
          h("figcaption", {}, h("b", {}, (ds.length > 1 ? (i + 1) + ". " : "") + (d.title || "Schéma")), d.note ? noteEl(d.note) : null)))) : null,
        vi ? h("div", { class: "bk-vid" }, h("h4", {}, "Vidéos et liens"), bl(vi)) : null);
    };
    const cats2 = cats, tot = list.filter(e => e.category !== "lexique").length;
    const tributeBox = tribute ? h("div", { class: "bk-trib" }, num ? h("span", { class: "bk-tnum" }, num) : null, h("span", { class: "bk-tname" }, tribute.toUpperCase())) : null;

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
          h("div", { class: "chips filter", style: "width:100%" }, [["dark", "Noir"], ["light", "Blanc"]].map(([k, l]) => h("button", { class: "chip" + (theme === k ? " on" : ""), onclick: () => { O.theme = k; rerender(); } }, l))),
          theme === "dark" ? h("div", { class: "two" }, U().field("Grand numéro en fond (vide = aucun)", numIn), U().field("Hommage : nom (vide = aucun)", triIn)) : null,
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
      h("article", { class: "paper bk " + theme },
        h("style", {}, theme === "dark" ? "@media print{@page{margin:0;size:A4}html,body{background:#000!important}}" : "@media print{@page{margin:0;size:A4}}"),
        theme === "dark" ? h("div", { class: "bk-ghostp" }, num || "") : null,
        h("div", { class: "bk-runfoot" }, h("span", {}, cur.team.name + " · Playbook"), h("span", {}, cur.season.label)),
        h("table", { class: "bk-wrap" }, h("thead", {}, h("tr", {}, h("td", {}, h("div", { class: "bk-sp top" })))), h("tfoot", {}, h("tr", {}, h("td", {}, h("div", { class: "bk-sp bot" })))), h("tbody", {}, h("tr", {}, h("td", {}, [
        h("section", { class: "bk-cover" },
          num && theme === "dark" ? h("div", { class: "bk-ghostc" }, num) : null,
          h("div", { class: "bk-ctop" }, logo, h("span", {}, "Saison " + cur.season.label)),
          h("div", { class: "bk-cmid" }, h("div", { class: "bk-ckicker" }, cur.team.name), h("h1", {}, "Playbook"), h("div", { class: "bk-crule" }),
            h("p", { class: "bk-csub" }, tot + " système" + (tot > 1 ? "s" : "") + " · attaque, défense, remises en jeu")),
          h("div", { class: "bk-cbot" }, tributeBox, h("div", { class: "bk-mention" }, O.cover))),
        h("section", { class: "bk-toc" }, h("h2", { class: "bk-h2" }, "Sommaire"),
          cats2.map(k => h("div", { class: "bk-tc" }, h("div", { class: "bk-tch" }, h("span", { class: "bk-letter" }, "ADSTL"[Object.keys(CAT).indexOf(k)]), h("b", {}, CAT[k]), h("i", {}, list.filter(e => e.category === k).length)),
            h("ol", {}, list.filter(e => e.category === k).map(e => h("li", {}, k === "lexique" ? null : h("span", { class: "bk-tcode" }, code(e)), h("span", { class: "bk-tt" }, e.title), e.call_name ? h("em", {}, "« " + e.call_name + " »") : null)))))),
        cats2.map(k => h("section", { class: "bk-cat" + (k === "lexique" ? " lex" : "") },
          h("div", { class: "bk-ch" }, h("span", { class: "bk-bigl" }, "ADSTL"[Object.keys(CAT).indexOf(k)]), h("div", {}, h("h2", {}, CAT[k]), h("span", {}, list.filter(e => e.category === k).length + (k === "lexique" ? " terme" + (list.filter(e => e.category === k).length > 1 ? "s" : "") : " système" + (list.filter(e => e.category === k).length > 1 ? "s" : "")))),
          ),
          k === "lexique" ? h("div", { class: "bk-lxg" }, list.filter(e => e.category === k).map(entry)) : list.filter(e => e.category === k).map(entry))),
        !list.length ? h("p", { class: "psub" }, "Aucune fiche à afficher.") : null])))))
    ];
  }
  Object.assign(window.Views, { playBook: view });
})();
