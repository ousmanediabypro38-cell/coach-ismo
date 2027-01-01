// Fiche joueur « affiche pro » : fond noir, nom en grand, chiffres de la saison, photo fondue dans le décor.
(function () {
  const h = (...a) => window.UI.h(...a);
  const bullets = t => { const l = (t || "").split(/\n|•|;|(?<=\.)\s+(?=[A-ZÉÈÀ])/).map(x => x.replace(/^[-–—*\s]+/, "").trim()).filter(Boolean); return l.length ? l : []; };
  const fmt = n => n == null ? null : (Math.round(10 * n) / 10).toString().replace(".", ",");
  const fd = iso => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(iso)).replace(".", "");

  function render(c) {
    const { p, m, team, season, name, has, cycles, gl, lastBilan, rows, pdf, logo } = c;
    const S = rows && rows.length && window.StatsUtil ? StatsUtil.summary(rows) : null, num = m.jersey_number;
    const parts = (name || "").trim().split(" "), first = parts[0], last = parts.slice(1).join(" ");
    const big = (last || first).toUpperCase(), sz = big.length > 11 ? 10.5 : big.length > 8 ? 13 : 16.5;
    const kpi = [];
    if (S) {
      kpi.push(["Matchs", S.gp]);
      if (S.minAvg != null) kpi.push(["Min / match", StatsUtil.mmss(S.minAvg)]);
      if (S.ptsAvg != null) kpi.push(["Pts / match", fmt(S.ptsAvg)]);
      if (S.fg != null) kpi.push(["Tirs", S.fg + " %"]);
      if (S.tp != null) kpi.push(["3 pts", S.tp + " %"]);
      if (S.ftp != null) kpi.push(["Lancers francs", S.ftp + " %"]);
      if (S.reb != null && S.reb > 0) kpi.push(["Rebonds / m", fmt(S.reb)]);
      if (S.ptsTot) kpi.push(["Points sur la saison", S.ptsTot]);
      if (S.hi) kpi.push(["Meilleur match", (S.hi.tracked ? S.hi.s.pts : S.hi.box.pts) + " pts"]);
    }
    const strengths = bullets(p.strengths).slice(0, 5), axes = bullets(p.to_improve).slice(0, 5);
    const goals = gl.slice(0, 4), recent = rows ? rows.slice(-4).reverse() : [];
    const ptsOfRow = r => r.tracked ? r.s.pts : r.box ? StatsUtil.boxPts(r.box) : null;
    const photo = pdf.photo && p.photo;
    const li = (t, ok) => h("li", {}, h("i", { class: ok ? "ok" : "" }), h("span", {}, t));

    return h("article", { class: "pro" + (photo ? " withphoto" : "") },
      h("style", {}, "@media print{@page{margin:0;size:A4}html,body{background:#000!important;height:296mm;overflow:hidden!important}}"),
      num != null ? h("div", { class: "pro-ghost" }, String(num)) : null,
      photo ? h("div", { class: "pro-photo" }, h("img", { src: p.photo, alt: "" })) : null,
      h("header", { class: "pro-top" }, logo || null, h("div", {}, h("b", {}, team ? team.name : ""), h("span", {}, season ? "Saison " + season.label : ""))),
      h("div", { class: "pro-id" },
        last ? h("div", { class: "pro-first" }, first) : null,
        h("div", { class: "pro-last", style: "font-size:" + sz + "cqw" }, last ? last.toUpperCase() : first.toUpperCase()),
        h("div", { class: "pro-tags" }, num != null ? h("span", { class: "pro-num" }, "#" + num) : null, p.position ? h("span", {}, p.position) : null, p.birth_year ? h("span", {}, p.birth_year) : null)),
      pdf.profil && p.role_note ? h("blockquote", { class: "pro-quote" }, p.role_note) : null,
      kpi.length && pdf.stats ? h("section", { class: "pro-nums" }, h("h4", {}, "Ses chiffres"), h("div", {}, kpi.slice(0, 6).map(([l, v]) => h("div", {}, h("b", {}, String(v)), h("span", {}, l))))) : null,
      pdf.profil && (strengths.length || axes.length) ? h("section", { class: "pro-cols" },
        strengths.length ? h("div", {}, h("h4", {}, "Points forts"), h("ul", {}, strengths.map(t => li(t, true)))) : null,
        axes.length ? h("div", {}, h("h4", {}, "Axes de progrès"), h("ul", {}, axes.map(t => li(t, false)))) : null) : null,
      h("section", { class: "pro-low" },
        pdf.objectifs && goals.length ? h("div", {}, h("h4", {}, "Objectifs"), h("ol", { class: "pro-time" }, goals.map(g => h("li", { class: g.status === "atteint" ? "done" : "" }, g.body)))) : null,
        pdf.stats && recent.length ? h("div", {}, h("h4", {}, "Derniers matchs"), h("table", {}, h("tbody", {}, recent.map(r => { const pt = ptsOfRow(r), e = r.e, res = e.score_us != null && e.score_them != null ? (e.score_us > e.score_them ? "V" : e.score_us < e.score_them ? "D" : "N") : "";
          return h("tr", {}, h("td", {}, fd(e.starts_at)), h("td", {}, e.opponent || "?"), h("td", { class: "r" + (res === "V" ? " w" : "") }, res ? res + " " + e.score_us + "-" + e.score_them : ""), h("td", { class: "r pts" }, pt != null ? pt + " pts" : "—")); })))) : null,
        pdf.bilan && has.bil ? h("div", { class: "wide" }, h("h4", {}, lastBilan.title || "Bilan"), h("p", {}, lastBilan.body)) : null),
      h("footer", { class: "pro-foot" }, h("b", {}, "COACH ISMO"), h("span", {}, new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" }).format(new Date()))));
  }
  window.PlayerPro = { render };
})();
