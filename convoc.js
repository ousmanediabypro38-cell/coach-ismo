// Convocation de match : présences des joueurs (réponses au sondage) et visuel de convocation à envoyer.
(function () {
  const DB = window.DB, U = () => window.UI, K = () => window.CalUtil;
  const h = (...a) => U().h(...a);
  const NS = "http://www.w3.org/2000/svg";
  const ST = { present: "Présent", peut_etre: "Peut-être", absent: "Absent" };
  const GREEN = "#1b6f3c", LG = "#4fd08a", BG = "#0a0a0a", BLUE = "#1b87d6", TAN = "#ecd2a3";
  const sv = (tag, attrs, ...kids) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) e.setAttribute(k, v);
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    return e;
  };
  const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const pad = n => String(n).padStart(2, "0");
  async function sha(key) {
    const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(key));
    const x = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    return x.slice(0, 8) + "-" + x.slice(8, 12) + "-4" + x.slice(13, 16) + "-8" + x.slice(17, 20) + "-" + x.slice(20, 32);
  }
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const paste = { text: "", msg: "" };           // saisie « coller la liste » gardée hors de l'écran

  // ---------- postes -> cases du terrain ----------
  // 0 haut gauche · 1 haut droite · 2 centre (raquette) · 3 bas gauche · 4 bas droite
  const POSTE_BOX = { 1: 3, 2: 4, 3: 0, 4: 1, 5: 2 };
  function posteOf(p) {
    const t = norm(p.position);
    const d = t.match(/[1-5]/); if (d) return +d[0];
    if (/meneur|point guard/.test(t)) return 1;
    if (/arriere|guard|shooteur/.test(t)) return 2;
    if (/ailier fort|ala forte|power/.test(t)) return 4;
    if (/ailier|wing/.test(t)) return 3;
    if (/pivot|interieur|center|centre/.test(t)) return 5;
    return 0;
  }
  function layout(players, boxes) {
    const out = [[], [], [], [], []];
    for (const p of players) {
      let b = boxes && boxes[p.id] != null ? boxes[p.id] : POSTE_BOX[posteOf(p)];
      if (b == null) { b = out.map((l, i) => [l.length, i]).sort((a, c) => a[0] - c[0])[0][1]; }
      out[b].push(p);
    }
    return out;
  }
  const CARPOOL = "Match à l'extérieur : anticipez le covoiturage !";
  const shortName = (p, all) => {
    const dup = all.filter(x => norm(x.first_name) === norm(p.first_name)).length > 1;
    return (p.first_name + (dup && p.last_name ? " " + p.last_name.charAt(0) + "." : "")).toUpperCase();
  };

  // ---------- visuel (1000 × 1414) ----------
  function visual(c, names, boxesNames) {
    const W = 1000, OFF = c.tribute ? 200 : 0, H = 1414 + OFF, F = "Barlow Condensed, Barlow, system-ui, sans-serif", F2 = "Barlow, system-ui, sans-serif";
    const t = (x, y, s, size, o) => sv("text", { x, y, "text-anchor": "middle", "font-size": size, "font-weight": (o && o.w) || 700, fill: (o && o.fill) || "#fff", "font-family": (o && o.f) || F }, s);
    const line = { stroke: "#fff", "stroke-width": 3, fill: "none" };
    const svg = sv("svg", { viewBox: "0 0 " + W + " " + H, class: "convsvg", role: "img", "aria-label": "Convocation" });
    const grp = sv("g", { transform: "translate(0," + OFF + ")" });
    const add = (...n) => grp.append(...n.flat(Infinity).filter(x => x != null && x !== false));
    const frame = (cx, cy) => sv("rect", { x: cx - 88, y: cy - 88, width: 176, height: 176, rx: 22, fill: "#fff" });   // logo encadré en blanc
    svg.append(sv("rect", { width: W, height: H, fill: BG }),
      c.bgnum ? sv("text", { x: 500, y: 950 + OFF * 0.6, "text-anchor": "middle", "font-size": 1060, "font-weight": 700, "letter-spacing": -10, fill: "#181818", stroke: "#303030", "stroke-width": 3, "font-family": F }, c.bgnum) : null, grp);
    add(
      t(500, 75, c.title.toUpperCase(), 46), t(500, 124, c.dateLine, 36, { fill: LG }),
      c.myLogo ? [frame(251, 241), sv("image", { href: c.myLogo, x: 176, y: 166, width: 150, height: 150, preserveAspectRatio: "xMidYMid meet" })]
        : [sv("circle", { cx: 251, cy: 241, r: 75, fill: GREEN }), t(251, 258, (c.club_short || "").toUpperCase(), 46, { fill: "#fff" })],
      t(251, 349, c.club_label1, 24), c.club_label2 ? t(251, 378, c.club_label2, 24) : null,
      t(500, 296, "VS", 70),
      c.oppLogo ? [frame(749, 255), sv("image", { href: c.oppLogo, x: 674, y: 180, width: 150, height: 150, preserveAspectRatio: "xMidYMid meet" })]
        : [sv("circle", { cx: 749, cy: 255, r: 78, fill: "none", stroke: "#999", "stroke-width": 4, "stroke-dasharray": "10 9" }), t(749, 267, c.oppInitials, 38, { fill: "#999" })],
      t(749, 366, c.oppName.toUpperCase(), 26),
      t(500, c.address ? 430 : 443, c.venueLine, c.address ? 38 : 40),
      c.address ? sv("text", { x: 500, y: 461, "text-anchor": "middle", "font-size": c.address.length > 62 ? 20 : 24, "font-weight": 500, fill: "#cfcfcf", "font-family": F2, textLength: c.address.length * (c.address.length > 62 ? 9 : 11) > 880 ? 880 : null, lengthAdjust: "spacingAndGlyphs" }, c.address) : null,
      c.meetLine ? t(500, c.address ? 499 : 486, c.meetLine, c.address ? 30 : 32, { fill: LG }) : null,
      sv("rect", { x: 48, y: 517, width: 904, height: 643, fill: TAN, stroke: "#fff", "stroke-width": 3 }),
      sv("rect", { x: 360, y: 518, width: 280, height: 330, fill: BLUE, stroke: "#fff", "stroke-width": 3 }),
      sv("path", { d: "M120 518 V675 A385 385 0 0 0 880 675 V518", ...line }),
      sv("path", { d: "M410 848 A90 90 0 0 1 590 848", ...line }),
      sv("path", { d: "M430 618 A70 70 0 0 0 570 618", ...line }),
      sv("line", { x1: 460, y1: 568, x2: 540, y2: 568, ...line }), sv("circle", { cx: 500, cy: 618, r: 15, ...line }),
      sv("path", { d: "M400 1160 A100 100 0 0 1 600 1160", ...line }));
    const R = [[70, 587, 267, 146], [663, 587, 268, 146], [382, 791, 236, 155], [112, 980, 266, 146], [622, 980, 267, 146]];
    R.forEach(([x, y, w, hh], i) => {
      add(sv("rect", { x, y, width: w, height: hh, fill: "#fff", stroke: "#111", "stroke-width": 7 }));
      const L = boxesNames[i], n = L.length || 1, size = n <= 2 ? 32 : n === 3 ? 30 : n === 4 ? 26 : 22, lh = n <= 3 ? 37 : n === 4 ? 31 : 26;
      const y0 = y + hh / 2 - (n - 1) * lh / 2 + size * 0.34;
      (L.length ? L : ["—"]).forEach((s, k) => add(t(x + w / 2, y0 + k * lh, s, size, { w: 600, fill: L.length ? "#111" : "#bbb" })));
    });
    add(t(500, 1207, "Responsables Goûter", 38), t(500, 1253, c.snack || "", 28, { w: 500, f: F2, fill: "#e8e8e8" }));
    // lignes du bas empilées : tee-shirt, table de marque (match à domicile), covoiturage
    let yy = 1314; const bottom = (s, size, fill) => { add(sv("text", { x: 500, y: yy, "text-anchor": "middle", "font-size": size, "font-weight": 700, fill: fill || "#fff", "font-family": F, textLength: s.length * (size * 0.43) > 900 ? 900 : null, lengthAdjust: "spacingAndGlyphs" }, s)); yy += size >= 34 ? 44 : 42; };
    if (c.tshirt) bottom("Prévoir Tee-Shirt " + c.tshirt.toUpperCase() + " !", 34);
    if (c.tableLine) bottom(c.tableLine, c.tshirt && c.carpool ? 28 : 32, LG);
    if (c.carpool) bottom(c.carpool, c.tshirt && c.tableLine ? 28 : 32, LG);
    if (c.tribute) {
      const nm = c.tribute.toUpperCase(), wN = nm.length * 38, tot = c.bgnum ? wN + 18 + 78 : wN, x0 = 500 - tot / 2;
      svg.append(sv("g", {}, sv("rect", { width: W, height: 186, fill: BG }), sv("line", { x1: 0, y1: 188, x2: W, y2: 188, stroke: "#444", "stroke-width": 2 }),
        sv("text", { x: 500, y: 44, "text-anchor": "middle", "font-size": 26, "font-weight": 600, "letter-spacing": 4, fill: "#bdbdbd", "font-family": F }, "EN HOMMAGE À"),
        sv("text", { x: x0, y: 122, "text-anchor": "start", "font-size": 88, "font-weight": 700, fill: "#fff", "font-family": F }, nm),
        c.bgnum ? [sv("rect", { x: x0 + wN + 18, y: 56, width: 78, height: 84, rx: 8, fill: "none", stroke: "#fff", "stroke-width": 4 }), sv("text", { x: x0 + wN + 18 + 39, y: 118, "text-anchor": "middle", "font-size": 66, "font-weight": 700, fill: "#fff", "font-family": F }, c.bgnum)] : null,
        c.tributeMsg ? sv("text", { x: 500, y: 168, "text-anchor": "middle", "font-size": 28, "font-weight": 500, fill: "#e8e8e8", "font-family": F2 }, c.tributeMsg) : null));
    }
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.dataset.h = H;
    return svg;
  }

  async function exportPng(svg, name) {
    try {
      const b64 = async f => { const r = await fetch(f); const a = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
      const [c7, c6, b5] = await Promise.all([b64("barlowc-700.woff2"), b64("barlowc-600.woff2"), b64("barlow-500.woff2")]);
      const copy = svg.cloneNode(true); copy.setAttribute("xmlns", NS); const HH = +svg.dataset.h || 1414; copy.setAttribute("width", 1000); copy.setAttribute("height", HH);
      const css = (fam, w, b) => "@font-face{font-family:'" + fam + "';font-weight:" + w + ";src:url(data:font/woff2;base64," + b + ") format('woff2');}";
      copy.insertBefore(sv("style", {}, css("Barlow Condensed", 700, c7) + css("Barlow Condensed", 600, c6) + css("Barlow", 500, b5)), copy.firstChild);
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml;charset=utf-8" }));
      const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const cv = document.createElement("canvas"); cv.width = 1000; cv.height = HH; const g = cv.getContext("2d"); g.fillStyle = BG; g.fillRect(0, 0, 1000, HH); g.drawImage(img, 0, 0); URL.revokeObjectURL(url);
      const blob = await new Promise(r => cv.toBlob(r, "image/png")), file = new File([blob], name + ".png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name + ".png"; document.body.append(a); a.click(); a.remove(); U().toast("Image enregistrée.");
    } catch (err) { U().toast("Export impossible sur cet appareil."); }
  }

  // ---------- feuille publiée sur la page de réponse des joueurs ----------
  let fontCache = null, pubTimer = null;
  async function fontCss() {
    if (fontCache) return fontCache;
    const b64 = async f => { const r = await fetch(f); const a = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
    const [c7, c6, b5] = await Promise.all([b64("barlowc-700.woff2"), b64("barlowc-600.woff2"), b64("barlow-500.woff2")]);
    const css = (fam, w, b) => "@font-face{font-family:'" + fam + "';font-weight:" + w + ";src:url(data:font/woff2;base64," + b + ") format('woff2');}";
    return (fontCache = css("Barlow Condensed", 700, c7) + css("Barlow Condensed", 600, c6) + css("Barlow", 500, b5));
  }
  async function rasterize(svg, mime, q) {
    const copy = svg.cloneNode(true); copy.setAttribute("xmlns", NS); const HH = +svg.dataset.h || 1414; copy.setAttribute("width", 1000); copy.setAttribute("height", HH);
    copy.insertBefore(sv("style", {}, await fontCss()), copy.firstChild);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const cv = document.createElement("canvas"); cv.width = 1000; cv.height = HH; const g = cv.getContext("2d"); g.fillStyle = BG; g.fillRect(0, 0, 1000, HH); g.drawImage(img, 0, 0); URL.revokeObjectURL(url);
    return cv.toDataURL(mime, q);
  }
  const hashStr = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return String(x >>> 0); };
  // Met la feuille de convocation à jour sur la page de réponse (seulement si elle a changé)
  async function publishFiche(id, svg, force) {
    const hash = hashStr(new XMLSerializer().serializeToString(svg));
    const cur = await DB.get("events", id); if (!cur || !cur.poll_token) return false;
    if (!force && cur.poll_fiche && cur.convoc && cur.convoc.fiche_hash === hash) return true;
    const img = await rasterize(svg, "image/jpeg", 0.82);
    const c2 = await DB.get("events", id); if (!c2 || !c2.poll_token) return false;
    c2.poll_fiche = img; c2.convoc = { ...(c2.convoc || {}), fiche_hash: hash, fiche_ts: new Date().toISOString() };
    await DB.save("events", c2); return true;
  }
  const schedulePublish = (id, svg) => { clearTimeout(pubTimer); pubTimer = setTimeout(() => { publishFiche(id, svg).catch(() => {}); }, 1200); };

  // ---------- écran ----------
  async function view(v) {
    const e = await DB.get("events", v.id);
    if (!e || e.deleted_at) { U().setView({ name: "cal" }); return []; }
    const rerender = () => U().setView({ name: "convoc", id: e.id });
    const [teams, mem, pl, av, events] = await Promise.all([U().loadTeams(), DB.live("memberships"), DB.live("players"), DB.live("match_availability"), DB.live("events")]);
    const t = teams.find(x => x.ts.id === e.team_season_id);
    const P = Object.fromEntries(pl.map(p => [p.id, p]));
    const mine = Object.fromEntries(av.filter(a => a.event_id === e.id).map(a => [a.player_id, a]));
    const teamMem = mem.filter(m => m.team_season_id === e.team_season_id && P[m.player_id] && !m.deleted_at);
    const sortP = (a, b) => (a.jersey ?? 999) - (b.jersey ?? 999) || a.first_name.localeCompare(b.first_name);
    // effectif de base + renforts R3 que tu as ajoutés toi-même à cette convocation
    const roster = teamMem.filter(m => !window.Memorial.gone(P[m.player_id], e.starts_at) || (mine[m.player_id] && !mine[m.player_id].deleted_at)).filter(m => m.squad !== "renfort" || (mine[m.player_id] && !mine[m.player_id].deleted_at)).map(m => ({ ...P[m.player_id], jersey: m.jersey_number, renfort: m.squad === "renfort" })).sort(sortP);
    const renOut = teamMem.filter(m => m.squad === "renfort" && !window.Memorial.gone(P[m.player_id], e.starts_at) && !roster.some(r => r.id === m.player_id)).map(m => ({ ...P[m.player_id], jersey: m.jersey_number, renfort: true })).sort(sortP);
    const venue = e.venue_id ? await DB.get("venues", e.venue_id) : null;

    // valeurs de départ : on reprend la dernière convocation de la même équipe
    const prev = events.filter(x => x.team_season_id === e.team_season_id && x.id !== e.id && x.convoc).sort((a, b) => b.starts_at.localeCompare(a.starts_at))[0];
    const base = prev ? prev.convoc : {};
    const startMs = new Date(e.starts_at).getTime();
    const C = { title: "Match de championnat", num: "", meetup: K().hm(new Date(startMs - 60 * 60000).toISOString()),
      club_short: base.club_short || "", club_label: base.club_label || (t ? t.team.name : ""), snack: base.snack || "Toute l'équipe, organisez vous !", tshirt: base.tshirt || "", bgnum: base.bgnum != null ? base.bgnum : "11",
      tribute: K().dkey(e.starts_at) === "2026-12-12" ? "Théo Lee" : "", tribute_msg: "Une minute de silence sera observée avant le match", ...(e.convoc || {}) };
    const boxes = C.boxes || {};
    const saveC = async patch => { const cur = await DB.get("events", e.id); cur.convoc = { ...C, ...(cur.convoc || {}), ...patch }; await DB.save("events", cur); };

    // --- disponibilités ---
    const setStatus = async (p, status) => {
      const id = await sha("avail:" + e.id + ":" + p.id), old = mine[p.id];
      if (old && !old.deleted_at && old.status === status) { await DB.remove("match_availability", old); rerender(); return; }
      const row = { id, event_id: e.id, player_id: p.id, status, convoked: status === "present", source: "coach", answered_at: new Date().toISOString(), deleted_at: null };
      const lastOne = roster.some(r => r.id === p.id) && roster.filter(p => !mine[p.id] || mine[p.id].deleted_at).length === 1 && (!old || old.deleted_at);
      await DB.save("match_availability", old ? { ...old, ...row } : row); rerender();
      if (lastOne && window.PresenceUtil) setTimeout(() => window.PresenceUtil.confirm(window.PresenceUtil.matchCfg(e), rerender), 250);   // dernier joueur noté : fenêtre de confirmation
    };
    const toggleConvoked = async p => { const old = mine[p.id]; if (!old) return; old.convoked = !old.convoked; await DB.save("match_availability", old); rerender(); };
    const cnt = s => roster.filter(p => mine[p.id] && !mine[p.id].deleted_at && mine[p.id].status === s).length;
    const noAnswer = roster.filter(p => !mine[p.id] || mine[p.id].deleted_at);
    const convoked = roster.filter(p => mine[p.id] && !mine[p.id].deleted_at && mine[p.id].convoked);
    // la page de réponse ne propose que les convoqués : on garde leur liste, même si l'un d'eux répond « absent »
    if (e.poll_token) { const cs = (e.convoc && e.convoc.sel) || [], add = convoked.map(p => p.id).filter(id => !cs.includes(id)); if (add.length) await saveC({ sel: [...cs, ...add] }); }

    const ta = h("textarea", { rows: 3, placeholder: "Colle ici les prénoms de ceux qui ont voté « présent » (un par ligne ou séparés par des virgules)" }, paste.text);
    ta.addEventListener("input", () => { paste.text = ta.value; });
    const applyPaste = async () => {
      const names = paste.text.split(/[\n,;]+/).map(s => s.replace(/^[\s\-•*\d.)]+/, "").trim()).filter(Boolean);
      let ok = 0; const miss = [];
      for (const n of names) {
        const k = norm(n), first = k.split(/\s+/)[0];
        const m = roster.filter(p => norm(p.first_name) === k || norm(p.first_name + " " + (p.last_name || "")) === k);
        const c = m.length === 1 ? m : roster.filter(p => norm(p.first_name) === first).length === 1 ? roster.filter(p => norm(p.first_name) === first) : roster.filter(p => lev(norm(p.first_name), first) <= 1);
        if (c.length === 1) { const p = c[0], id = await sha("avail:" + e.id + ":" + p.id), old = mine[p.id];
          const row = { id, event_id: e.id, player_id: p.id, status: "present", convoked: true, source: "coach", answered_at: new Date().toISOString(), deleted_at: null };
          await DB.save("match_availability", old ? { ...old, ...row } : row); ok++; }
        else miss.push(n);
      }
      paste.text = ""; paste.msg = ok + " joueur(s) marqué(s) présent(s)" + (miss.length ? ". Non retrouvés : " + miss.join(", ") : "") + "."; rerender();
    };

    // --- visuel ---
    const d = new Date(e.starts_at);
    const dateLine = K().cap(K().dayFmt.format(d)) + " " + new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(d);
    const opp = e.opponent || "Adversaire", teamLbl = C.club_label || "";
    const cut = teamLbl.indexOf(" «") > 0 ? teamLbl.indexOf(" «") : teamLbl.length > 24 ? teamLbl.lastIndexOf(" ", 24) : -1;
    const lab = cut > 0 ? [teamLbl.slice(0, cut).trim(), teamLbl.slice(cut).trim()] : [teamLbl, ""];
    const names = convoked.map(p => ({ id: p.id, p }));
    // table de marque (match à domicile) : postes et joueurs, gardés dans la convocation
    const isHome = e.home_away !== "exterieur";
    const DEFAULT_ROLES = ["Marqueur", "Chronométreur", "24 secondes"];
    const tableRows = (() => { const t0 = Array.isArray(C.table) ? C.table.slice() : []; for (const r of DEFAULT_ROLES) if (!t0.some(x => x.role === r)) t0.push({ role: r, pid: null }); return t0; })();
    const tableOn = isHome ? tableRows.filter(x => x.pid && P[x.pid]) : [];
    const tableOf = Object.fromEntries(tableOn.map(x => [x.pid, x.role]));
    const setTable = async rows => { await saveC({ table: rows.filter(x => x.pid || !DEFAULT_ROLES.includes(x.role)) }); rerender(); };
    const addrDefault = venue ? [venue.address, venue.city].filter(Boolean).join(", ") : "";
    const addrNow = C.address != null ? C.address : addrDefault;
    const away = e.home_away === "exterieur", carpoolOn = C.carpool != null ? !!C.carpool : away;
    const L = layout(convoked, boxes);
    const tableLine = tableOn.length ? "Table de marque : " + tableOn.map(x => x.role + " " + P[x.pid].first_name).join(" · ") : "";
    const cdata = { tableLine, title: C.title + (C.num ? " N°" + C.num : ""), dateLine, club_short: C.club_short, club_label1: lab[0], club_label2: lab[1],
      oppName: opp, oppInitials: opp.split(/\s+/).map(w => w.charAt(0)).join("").slice(0, 3).toUpperCase(),
      venueLine: [venue ? venue.name : e.venue_name, K().hm(e.starts_at)].filter(Boolean).join(" - "), address: addrNow, carpool: carpoolOn ? (C.carpool_text || CARPOOL) : "", meetLine: C.meetup ? "RDV à " + C.meetup : "", snack: C.snack, tshirt: C.tshirt, bgnum: (C.bgnum || "").trim(), tribute: (C.tribute || "").trim(), tributeMsg: (C.tribute_msg || "").trim() };
    cdata.myLogo = await LogoUtil.dataUrl(LogoUtil.teamLogoSrc(t ? t.team : null)).catch(() => null);
    const club = await LogoUtil.clubFor(e.opponent); cdata.oppLogo = club ? club.logo : null;
    const svg = visual(cdata, null, L.map(l => l.map(p => shortName(p, convoked))));
    if (e.poll_token) schedulePublish(e.id, svg);

    const oppFile = h("input", { type: "file", accept: "image/*", class: "hidden", onchange: async ev => {
      const f = ev.target.files[0]; if (!f) return; ev.target.value = "";
      try { await LogoUtil.setClub(e.opponent, await LogoUtil.pickImage(f)); rerender(); } catch (x) { U().toast("Cette image n'est pas lisible."); }
    } });
    const inp = (label, key, ph, type) => { const i = h("input", { type: type || "text", value: C[key] || "", placeholder: ph || "" }); i.addEventListener("change", async () => { await saveC({ [key]: i.value.trim() }); rerender(); }); return U().field(label, i); };


    // --- lien de réponse pour les joueurs ---
    const pollUrl = e.poll_token ? new URL("reponse.html?t=" + e.poll_token, location.href).href : null;
    const minors = t && /u\s*\d{2}|\bu1\d|cadet|minime|poussin|benjamin/i.test(t.team.name);
    const makeLink = async () => {
      if (minors && !confirm("Cette équipe est composée de mineurs. Le lien affiche les prénoms des joueurs à toute personne qui l'a. Créer quand même le lien ?")) return;
      const b = new Uint8Array(16); crypto.getRandomValues(b);
      const cur = await DB.get("events", e.id); cur.poll_token = Array.from(b, x => x.toString(16).padStart(2, "0")).join(""); await DB.save("events", cur); rerender();
    };
    const shareLink = async () => {
      const text = "Convocation" + (e.opponent ? " contre " + e.opponent : "") + " : regarde la feuille et confirme ici";
      try { if (navigator.share) { await navigator.share({ text, url: pollUrl }); return; } } catch (x) { if (x && x.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(text + "\n" + pollUrl); U().toast("Lien copié : colle-le dans ton groupe."); } catch (x) { U().toast("Copie impossible : " + pollUrl); }
    };
    const ficheTs = e.convoc && e.convoc.fiche_ts ? new Date(e.convoc.fiche_ts) : null;
    const linkCard = h("section", { class: "card" }, h("h3", { class: "tight" }, "Envoyer aux joueurs"),
      !pollUrl ? [h("p", { class: "sub" }, "Crée le lien de réponse. Chaque joueur y voit la feuille de convocation ci-dessous et répond en un clic (« Je viens / Peut-être / Je ne viens pas »). Les réponses arrivent ici toutes seules."),
          h("div", { class: "btns wrap" }, h("button", { onclick: makeLink }, "Créer le lien"))]
        : [h("p", { class: "sub" }, e._dirty ? "Le lien sera actif dès que l'appli aura synchronisé (pastille verte en haut). Attends avant de l'envoyer." : "Lien prêt. Il se ferme tout seul 1 jour après le match."),
          h("p", { class: "sub" }, e.poll_fiche ? "Feuille publiée sur la page de réponse" + (ficheTs ? " (mise à jour à " + K().hm(ficheTs.toISOString()) + ")" : "") + ". Elle se met à jour toute seule quand tu modifies la convocation." : "La feuille se publie dans quelques secondes sur la page de réponse."),
          h("input", { readonly: "true", value: pollUrl, onfocus: ev => ev.target.select() }),
          h("div", { class: "btns wrap" },
            h("button", { onclick: async () => { await publishFiche(e.id, svg, true).catch(() => {}); U().setView({ name: "convocSend", id: e.id }); } }, Icon("upload", 16), "Envoyer en privé aux convoqués"),
            h("button", { class: "small", onclick: shareLink }, Icon("upload", 16), "Lien pour le groupe"),
            h("button", { class: "small ghost", onclick: async () => { try { await publishFiche(e.id, svg, true); U().toast("Feuille mise à jour sur la page de réponse."); } catch (x) { U().toast("Mise à jour impossible."); } } }, "Mettre la feuille à jour"),
            h("button", { class: "small", onclick: async () => { if (window.AppSync) await window.AppSync(true); rerender(); } }, "Actualiser les réponses"),
            h("button", { class: "small ghost danger", onclick: async () => { if (!confirm("Désactiver ce lien ? Les joueurs ne pourront plus répondre avec.")) return; const cur = await DB.get("events", e.id); cur.poll_token = null; cur.poll_fiche = null; await DB.save("events", cur); rerender(); } }, "Désactiver"))]);

    return [
      h("button", { class: "small ghost back", onclick: () => U().setView({ name: "event", id: e.id }) }, Icon("chevL", 18), "Fiche de la rencontre"),
      h("h2", {}, "Convocation et présences"),
      h("p", { class: "big" }, (t ? t.team.name : "") + " — " + (e.opponent || "match") + " · " + K().cap(K().dayFmt.format(d))),

      linkCard,
      h("h3", {}, "Présences"),
      h("section", { class: "card" },
        h("div", { class: "chips" }, h("span", { class: "pill ok" }, cnt("present") + " présents"), h("span", { class: "pill warn" }, cnt("peut_etre") + " peut-être"), h("span", { class: "pill bad" }, cnt("absent") + " absents"), h("span", { class: "pill" }, noAnswer.length + " sans réponse"), h("span", { class: "pill " + (convoked.length > 12 ? "bad" : "ok") }, convoked.length + " convoqués")),
        h("p", { class: "sub" }, "Note la réponse de chaque joueur. Un « Présent » est convoqué d'office : appuie sur « Convoqué ✓ » pour le mettre de côté (il n'apparaît plus dans les cases). Un « Peut-être » se convoque de la même façon."),
        convoked.length > 12 ? h("p", { class: "sub", style: "color:#ef5b50" }, "Attention : une feuille de match accepte 12 joueurs au maximum, tu en as " + convoked.length + " de convoqués.") : null,
        roster.length ? roster.map(p => { const a = mine[p.id] && !mine[p.id].deleted_at ? mine[p.id] : null;
          return h("div", { class: "att-row sheet" },
            h("div", { class: "att-name" }, h("span", { class: "num" }, p.jersey != null ? p.jersey : ""), h("span", {}, p.first_name + (p.last_name ? " " + p.last_name : "")), a && a.source === "lien" ? h("span", { class: "pill ok" }, "lien") : null, p.renfort ? h("span", { class: "pill warn" }, "R3") : null, tableOf[p.id] ? h("span", { class: "pill warn" }, "Table : " + tableOf[p.id]) : null, p.position ? h("span", { class: "sub" }, p.position) : null),
            h("div", { class: "btns" },
              a && (a.status === "peut_etre" || a.status === "present") ? h("button", { type: "button", class: "small " + (a.convoked ? "" : "ghost"), title: "Apparaît (ou non) dans les cases de la convocation", onclick: () => toggleConvoked(p) }, a.convoked ? "Convoqué ✓" : "Non convoqué") : null,
              h("div", { class: "seg" }, Object.entries(ST).map(([k, l]) => h("button", { type: "button", class: "segb " + (k === "absent" ? "absent" : "") + (a && a.status === k ? " on" : ""), onclick: () => setStatus(p, k) }, l)))));
        }) : h("p", { class: "sub" }, "Aucun joueur dans cette équipe."),
        renOut.length ? (() => { const sel = h("select", {}, h("option", { value: "" }, "— ajouter un renfort R3 à la convocation —"), renOut.map(x => h("option", { value: x.id }, x.first_name + (x.last_name ? " " + x.last_name : ""))));
          return h("div", { class: "btns wrap" }, sel, h("button", { type: "button", class: "small", onclick: () => { const x = renOut.find(r => r.id === sel.value); if (x) setStatus(x, "present"); else U().toast("Choisis un renfort."); } }, Icon("plus", 16), "Ajouter")); })() : null,
        h("h3", {}, "Coller la liste des présents"), ta,
        h("div", { class: "btns wrap" }, h("button", { class: "small", onclick: () => { const names = paste.text.trim(); window.PresenceUtil.byList(window.PresenceUtil.matchCfg(e), rerender, names); paste.text = ""; } }, "Vérifier et marquer présents"),
          h("button", { class: "small ghost", onclick: () => window.PresenceUtil.confirm(window.PresenceUtil.matchCfg(e), rerender) }, Icon("check", 16), "Valider les présences"),
          noAnswer.length ? h("button", { class: "small ghost", onclick: async () => { for (const p of noAnswer) { const id = await sha("avail:" + e.id + ":" + p.id), old = mine[p.id];
            await DB.save("match_availability", old ? { ...old, status: "absent", convoked: false, deleted_at: null } : { id, event_id: e.id, player_id: p.id, status: "absent", convoked: false, source: "coach", answered_at: new Date().toISOString() }); } rerender(); } }, "Le reste : absents") : null),
        paste.msg ? h("p", { class: "sub" }, paste.msg) : null),

      isHome ? [h("h3", {}, "Table de marque"), h("section", { class: "card" },
        h("p", { class: "sub" }, "Les joueurs qui tiennent la table ce jour-là. Ils apparaissent en bas de la convocation et à côté de leur nom dans la liste des présences."),
        tableRows.map((r, i) => { const sel = h("select", {}, h("option", { value: "" }, "— choisir un joueur —"), roster.map(p => h("option", { value: p.id, selected: r.pid === p.id }, (p.jersey != null ? "#" + p.jersey + " " : "") + p.first_name + (p.last_name ? " " + p.last_name : "") + (mine[p.id] && !mine[p.id].deleted_at && mine[p.id].convoked ? " (convoqué)" : ""))));
          sel.addEventListener("change", () => { const nt = tableRows.map(x => ({ ...x })); nt[i].pid = sel.value || null; setTable(nt); });
          return h("div", { class: "trow" }, h("div", { class: "tlab" }, r.role), sel, !DEFAULT_ROLES.includes(r.role) ? h("button", { type: "button", class: "small ghost danger icononly", "aria-label": "Retirer le poste", onclick: () => setTable(tableRows.filter((_, k) => k !== i)) }, Icon("trash", 16)) : null); }),
        (() => { const i = h("input", { placeholder: "Ajouter un poste (ex. Tablette, Buvette)" }); const add = () => { const v = i.value.trim(); if (v && !tableRows.some(x => x.role === v)) setTable([...tableRows, { role: v, pid: null }]); };
          i.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); add(); } }); return h("div", { class: "btns wrap" }, i, h("button", { type: "button", class: "small", onclick: add }, Icon("plus", 16), "Ajouter")); })())] : null,

      h("h3", {}, "Convocation"),
      h("section", { class: "card" },
        h("div", { class: "two" }, inp("Titre", "title", "Match de championnat"), inp("Numéro du match (facultatif)", "num", "ex. 6")),
        h("div", { class: "two" }, inp("Rendez-vous à", "meetup", "", "time"), inp("Tee-shirt (facultatif)", "tshirt", "ex. blanc")),
        inp("Équipe affichée sous le logo", "club_label", "ex. Eybens · Seniors DM3 « Pré D2 »"),
        (() => { const i = h("input", { value: addrNow, placeholder: addrDefault || "ex. Gymnase des Ovalistes, 12 rue du Stade, 38320 Eybens" }); i.addEventListener("change", async () => { await saveC({ address: i.value.trim() }); rerender(); });
          return U().field("Adresse du gymnase" + (addrDefault && C.address == null ? " (reprise de la fiche du lieu)" : ""), i); })(),
        h("label", { class: "check" }, h("input", { type: "checkbox", checked: carpoolOn, onchange: async ev => { await saveC({ carpool: ev.target.checked }); rerender(); } }), "Message covoiturage" + (away ? " (match à l'extérieur : activé d'office)" : "")),
        carpoolOn ? inp("Texte du message covoiturage", "carpool_text", CARPOOL) : null,
        inp("Message du bas", "snack", "Toute l'équipe, organisez vous !"),
        h("div", { class: "two" }, inp("Grand numéro en fond (vide = aucun)", "bgnum", "ex. 11"), inp("Bandeau d'hommage : nom (vide = pas de bandeau)", "tribute", "ex. Théo Lee")),
        C.tribute ? inp("Bandeau d'hommage : message", "tribute_msg", "Une minute de silence sera observée avant le match") : null,
        h("p", { class: "sub" }, "Les noms se rangent par poste : 1 en bas à gauche, 2 en bas à droite, 3 en haut à gauche, 4 en haut à droite, 5 dans la raquette. Un joueur sans poste reconnu va dans la case la moins remplie. Le poste se règle dans la fiche du joueur.")),
      h("section", { class: "card" }, h("h3", { class: "tight" }, "Logo de l'adversaire"),
        h("div", { class: "oppbox" }, cdata.oppLogo ? LogoUtil.img(cdata.oppLogo, "logoprev") : h("span", { class: "logoprev auto" }, "?"),
          h("div", {}, h("p", { class: "sub" }, e.opponent ? (cdata.oppLogo ? "Logo de " + e.opponent + " enregistré : il sera repris à chaque match contre ce club." : "Choisis le logo de " + e.opponent + " (image de ta galerie ou d'une capture). Il sera retenu pour les prochains matchs contre ce club.") : "Indique d'abord le nom de l'adversaire dans la fiche de la rencontre."),
            h("div", { class: "btns wrap" },
              e.opponent ? h("button", { class: "small", onclick: () => oppFile.click() }, Icon("upload", 16), cdata.oppLogo ? "Changer le logo" : "Choisir le logo") : null,
              cdata.oppLogo ? h("button", { class: "small ghost danger", onclick: async () => { await LogoUtil.setClub(e.opponent, null); rerender(); } }, "Retirer") : null))), oppFile),
      convoked.length ? h("section", { class: "card" }, h("h3", { class: "tight" }, "Changer la case d'un joueur"),
        h("div", { class: "boxfix" }, convoked.map(p => { const cur = boxes[p.id] != null ? boxes[p.id] : (POSTE_BOX[posteOf(p)] ?? ""); const sel = h("select", {}, h("option", { value: "" }, "Selon le poste"),
          ["Haut gauche", "Haut droite", "Raquette", "Bas gauche", "Bas droite"].map((n, i) => h("option", { value: i, selected: boxes[p.id] === i }, n)));
          sel.addEventListener("change", async () => { const nb = { ...boxes }; if (sel.value === "") delete nb[p.id]; else nb[p.id] = +sel.value; await saveC({ boxes: nb }); rerender(); });
          return h("label", { class: "inline" }, p.first_name, sel); }))) : null,
      h("div", { class: "convwrap" }, svg),
      !convoked.length ? h("p", { class: "sub" }, "Aucun joueur convoqué pour l'instant : marque des présents ci-dessus, ils apparaissent dans les cases.") : null,
      h("div", { class: "btns wrap" },
        h("button", { onclick: async () => { await exportPng(svg, ("convocation-" + (e.opponent || "match") + "-" + K().dkey(e.starts_at)).replace(/[^\w-]+/g, "_")); } }, Icon("upload", 18), "Exporter la convocation en image")),
    ];
  }

  Object.assign(window.Views, { convoc: view });
})();
