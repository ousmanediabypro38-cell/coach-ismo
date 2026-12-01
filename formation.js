// Formation : tes formations de coach (BF jeunes, DETB, à venir) avec documents, notes et tâches.
(function () {
  const DB = window.DB, U = () => window.UI, h = (...a) => U().h(...a);
  const STATUS = { a_venir: { n: "À venir", c: "" }, en_cours: { n: "En cours", c: "warn" }, terminee: { n: "Terminée", c: "ok" } };
  const fdraft = {};

  async function sha(key) {
    const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(key));
    const x = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
    return x.slice(0, 8) + "-" + x.slice(8, 12) + "-4" + x.slice(13, 16) + "-8" + x.slice(17, 20) + "-" + x.slice(20, 32);
  }
  const D = id => "https://drive.google.com/file/d/" + id + "/view";
  const F = id => "https://drive.google.com/drive/folders/" + id;
  // Documents déjà présents dans ton Drive « Coach Ismo » (liens seulement : rien n'est copié).
  const SEED = [
    { key: "bfj-2026", title: "BF Jeunes 2026-2027", organisme: "Comité de l'Isère", status: "en_cours", items: [
      ["Guide et stage", "Guide de formation BFJ", D("1gUpy4WYc0K5DYF3KY5t7t7NtlumtkQ83")],
      ["Guide et stage", "Convocation au stage (session 1)", D("1qHz96pZpmF41ngw0IwKNUrfvRCfcc-bo")],
      ["Guide et stage", "Résultat du questionnaire BFJ", D("1V127cWmaOP4VtG5Qx-uX8JYne1q6TTMv")],
      ["Guide et stage", "Les signes en basketball", D("1agWg2-H_8jl5RR08O_b3svZQCFNbSXSF")],
      ["Fiches U13 et U15", "BFJ U13 — terrain entier", D("1XUPLfanE6SfPF_U5MKxH1w7Yd7Kluuem")],
      ["Fiches U13 et U15", "BFJ U13 — demi-terrain", D("1ot4n208FBRkB5M8ayf737ZoGhBEoPb56")],
      ["Fiches U13 et U15", "BFJ U15 — terrain entier", D("1fblfYiCauKaJG6vOqYZw9A51eY8Jt9IY")],
      ["Fiches U13 et U15", "BFJ U15 — demi-terrain", D("14qY3G-bDz3joztoxjZ4ZlOXJrFMI8c3P")],
      ["Fiches U13 et U15", "Fiche BFJ U13 — 3 stops", D("1X1blsZmw1CqZIjN1Ao0iVX6syIMyaqSU")],
      ["Fiches U13 et U15", "Fiches exercices BFJ (dossier compressé)", D("1dQuP6M2tfTxAAsDq28i2zi1kARl-0gC8")],
      ["Documents complémentaires", "BFJ — Communiquer et animer", D("1mONtr40Eisk2476v0q0vnhn2fbGlmRpr")],
      ["Documents complémentaires", "BFJ — Jeu rapide", D("1eg6AlskTrYO53zev5yMr7X5VI5alvuGD")],
      ["Documents complémentaires", "BFJ — Fiche technique : situations de référence Jeu rapide", D("1a1MOJJ5n_VJaKWzhSy_VaG9vmbCWN9Vu")],
      ["Documents complémentaires", "BFJ — 1c1", D("1mJdcaJBgxphU2xDzEQkmnp2RocQZNA5o")],
      ["Interventions", "Intervention BFJ — étape 2", D("1l5iJqFaQ1l0MBFXanEm5WD0UkO_tUTj2")],
      ["Dossiers Drive", "BF 2026-2027 (tout le dossier)", F("1wsFS40LTTsZe4Z535e2uXA3geaSURg8E")],
      ["Dossiers Drive", "Situation à préparer", F("1Ti84XvJ08W-YNAcFMwboy0F5Hn0aX2aT")],
      ["Dossiers Drive", "Interventions", F("1HXiXkIJLuSvw4_9Mg3fMzGlbp2k1cqZU")],
      ["Dossiers Drive", "Séance U13 à envoyer", F("1PkMo1wL8k52K5Qp3IRgWavbgS3KSXCiW")]] },
    { key: "detb", title: "DETB", organisme: "", status: "a_venir", items: [["Dossier", "Dossier DETB (PDF)", D("1tuk61I3Qn0Oro6_FnI2xKsK8Xr54WN7C")]] },
  ];

  async function seed() {
    const S = window.FormationSeed || { VIDEOS: [], PROTOCOLES: [], CONSEILS: [], FOLDERS: [] };
    const have = await DB.all("formations"), haveI = await DB.all("formation_items");
    let pos = have.length, n = 0;
    for (const f of SEED) {
      const fid = await sha("formation:" + f.key);
      const old = have.find(x => x.id === fid);
      if (!old) await DB.save("formations", { id: fid, title: f.title, organisme: f.organisme || null, status: f.status, position: pos++ });
      else if (old.deleted_at) continue;
      let i = 0;
      const put = async (k, row) => {
        const id = await sha("formation-item:" + f.key + ":" + k);
        if (!haveI.some(x => x.id === id)) { await DB.save("formation_items", { id, formation_id: fid, position: i, ...row }); n++; }
        i++;
      };
      for (const [grp, title, url] of f.items) await put(url, { kind: "lien", group_name: grp, title, url });
      if (f.key === "bfj-2026") {
        for (const [grp, title, url] of S.FOLDERS) await put(url, { kind: "lien", group_name: grp, title, url });
        for (const p of S.PROTOCOLES) await put("protocole:" + p.key, { kind: "protocole", group_name: "Protocoles du formateur", title: p.title, url: p.url, body: p.body, data: { exkind: p.exkind } });
        for (const v of S.VIDEOS) await put(v.url, { kind: "video", group_name: v.g, title: v.title, url: v.url, data: { mb: v.mb } });
        for (const c of S.CONSEILS) await put("conseil:" + c.title.slice(0, 40), { kind: "conseil", group_name: c.g, title: c.title, body: "Source : PDF « Situations pédagogiques : le 1 contre 1 » (Vichy, 29/09 au 01/10/2026)" });
      }
    }
    return n;
  }

  const isFolder = u => /\/folders\//.test(u || "");
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  const bodyText = t => h("div", { class: "notebody" }, String(t || "").split(/(https?:\/\/[^\s]+)/g).map(p => /^https?:\/\//.test(p) ? h("a", { href: p, target: "_blank", rel: "noopener noreferrer", class: "xlink" }, p) : p));
  const size = mb => !mb ? "" : mb >= 1000 ? (mb / 1000).toFixed(1).replace(".", ",") + " Go" : mb + " Mo";
  const fmtT = s => { const m = String(s).trim(); return /^\d{1,3}:\d{2}$/.test(m) ? m : null; };
  const ftab = {};
  const rerenderF = fid => U().setView({ name: "formation", id: fid });

  // Texte d'un protocole : « # Bloc », « > consigne », « - exercice », le reste = introduction
  function parseProto(t) {
    const out = { intro: [], blocks: [] }; let cur = null;
    for (const raw of String(t || "").split("\n")) {
      const l = raw.trim(); if (!l) continue;
      if (l.startsWith("# ")) out.blocks.push(cur = { title: l.slice(2), desc: [], items: [] });
      else if (!cur) out.intro.push(l);
      else if (l.startsWith("> ")) cur.desc.push(l.slice(2));
      else if (l.startsWith("- ")) cur.items.push(l.slice(2));
      else cur.desc.push(l);
    }
    return out;
  }
  const protoText = it => { const p = parseProto(it.body); return [p.intro.join("\n"), ...p.blocks.map(b => b.title + "\n" + b.desc.join(" ") + (b.items.length ? "\n" + b.items.map((x, i) => (i + 1) + ") " + x).join("\n") : ""))].filter(Boolean).join("\n\n"); };

  // ---------- capture rapide (fenêtre) ----------
  async function quickCapture() {
    const fs = (await DB.live("formations")).sort((a, b) => (a.position || 0) - (b.position || 0));
    if (!fs.length) { U().toast("Crée d'abord une formation."); return; }
    const sel = h("select", {}, fs.map(f => h("option", { value: f.id }, f.title)));
    const ta = h("textarea", { rows: 4, placeholder: "Le conseil, la phrase à retenir…" });
    const th = h("input", { placeholder: "Thème (facultatif) : Pédagogie, Jeu rapide…" });
    const star = h("input", { type: "checkbox", checked: true, id: "qcstar" });
    window.Modal.open({ title: "Noter un conseil", body: h("div", {}, ta, U().field("Thème", th), U().field("Formation", sel), h("label", { class: "check", for: "qcstar" }, star, "À appliquer cette semaine ★")),
      actions: [{ label: "Enregistrer", primary: true, onclick: async () => {
        const t = ta.value.trim(); if (!t) { U().toast("Écris le conseil d'abord."); return false; }
        const its = (await DB.live("formation_items")).filter(i => i.formation_id === sel.value);
        await DB.save("formation_items", { formation_id: sel.value, kind: "conseil", title: t, group_name: th.value.trim() || null, starred: star.checked, position: its.length });
        U().toast("Conseil noté."); U().setView({ name: "formations" });
      } }, { label: "Annuler", close: true }] });
  }

  // ---------- liste ----------
  async function listView() {
    if (!(await DB.getMeta("formation_seed_v61")) && (await DB.live("formations")).length) { try { await seed(); await DB.setMeta("formation_seed_v61", 1); } catch (e) { console.warn(e); } }
    const [fs, its] = await Promise.all([DB.live("formations"), DB.live("formation_items")]);
    fs.sort((a, b) => (a.position || 0) - (b.position || 0));
    const seedBtn = h("button", { onclick: async () => { const n = await seed(); await DB.setMeta("formation_seed_v61", 1); U().toast(n ? n + " éléments ajoutés." : "Tout est déjà là."); U().setView({ name: "formations" }); } }, Icon("upload", 18), "Ajouter mes documents BF jeunes et DETB");
    const q = (window.__fq || "").trim().toLowerCase();
    const search = h("input", { type: "search", placeholder: "Chercher un conseil, une vidéo, un exercice…", value: window.__fq || "" });
    search.addEventListener("change", () => { window.__fq = search.value; U().setView({ name: "formations" }); });
    const hit = it => [it.title, it.body, it.group_name].some(t => (t || "").toLowerCase().includes(q));
    const open = it => it.kind === "video" ? { name: "formationVideo", id: it.id } : it.kind === "protocole" ? { name: "formationProtocol", id: it.id } : it.kind === "lien" && it.url ? null : { name: "formation", id: it.formation_id };
    const KL = { video: "Vidéo", conseil: "Conseil", protocole: "Exercice", lien: "Document", note: "Note", todo: "Tâche" };
    if (q) {
      const res = its.filter(hit).slice(0, 60);
      return [h("div", { class: "row" }, h("h2", {}, "Formation"), h("button", { class: "ghost", onclick: () => { window.__fq = ""; U().setView({ name: "formations" }); } }, "Effacer la recherche")), search,
        res.length ? h("section", { class: "card" }, res.map(it => { const o = open(it); return h(o ? "button" : "a", o ? { class: "item btnitem", onclick: () => U().setView(o) } : { class: "item btnitem", href: it.url, target: "_blank", rel: "noopener noreferrer", style: "text-decoration:none;color:inherit" },
          h("div", { style: "flex:1;min-width:0" }, h("strong", {}, it.title), h("div", { class: "sub" }, [it.group_name, (it.body || "").slice(0, 70)].filter(Boolean).join(" · "))), h("span", { class: "pill" }, KL[it.kind] || it.kind)); }))
          : U().empty("search", "Aucun résultat", "Essaie un autre mot.", null)];
    }
    const hot = its.filter(i => i.kind === "conseil" && i.starred && !i.done).slice(0, 4);
    const cnt = k => its.filter(i => i.kind === k).length;
    return [
      h("div", { class: "row" }, h("div", {}, h("h2", {}, "Formation"), h("p", { class: "sub" }, "Tout ce que tu apprends, retrouvable et réutilisable.")),
        h("div", { class: "btns" }, h("button", { onclick: quickCapture }, Icon("plus", 18), "Capture rapide"), h("button", { class: "ghost", onclick: () => U().setView({ name: "formationForm" }) }, "Nouvelle formation"))),
      search,
      hot.length ? [h("h3", {}, "À appliquer cette semaine"), h("section", { class: "card" }, hot.map(c => h("div", { class: "item" },
        h("span", { style: "color:var(--amber);font-size:1.2rem;margin-right:10px" }, "★"),
        h("div", { style: "flex:1;min-width:0" }, h("strong", {}, c.title), c.group_name ? h("div", { class: "sub" }, c.group_name) : null),
        h("button", { class: "small ghost", onclick: async () => { c.done = true; c.starred = false; await DB.save("formation_items", c); U().setView({ name: "formations" }); } }, "Fait"))))] : null,
      fs.length ? [h("div", { class: "chips" }, h("span", { class: "pill" }, cnt("video") + " vidéos"), h("span", { class: "pill" }, cnt("conseil") + " conseils"), h("span", { class: "pill" }, cnt("protocole") + " exercices"), h("span", { class: "pill" }, cnt("lien") + " documents")), h("h3", {}, "Mes formations")] : null,
      fs.length ? fs.map(f => {
        const mine = its.filter(i => i.formation_id === f.id), todos = mine.filter(i => i.kind === "todo"), done = todos.filter(i => i.done).length;
        const st = STATUS[f.status] || STATUS.en_cours, n = k => mine.filter(i => i.kind === k).length;
        return h("button", { class: "item btnitem", onclick: () => U().setView({ name: "formation", id: f.id }) },
          h("div", { style: "flex:1;min-width:0" }, h("strong", {}, f.title),
            h("div", { class: "sub" }, [f.organisme, n("video") ? n("video") + " vidéos" : null, n("conseil") ? n("conseil") + " conseils" : null, n("protocole") ? n("protocole") + " exercices" : null, n("lien") + " document(s)", n("note") ? n("note") + " note(s)" : null, todos.length ? done + "/" + todos.length + " tâches" : null].filter(Boolean).join(" · "))),
          h("span", { class: "pill " + st.c }, st.n));
      }) : U().empty("book", "Aucune formation pour le moment", "Range ici tes formations de coach : vidéos, conseils, exercices et documents. Je peux déjà y mettre tes documents BF jeunes et ton dossier DETB depuis ton Drive.", seedBtn),
    ];
  }

  // ---------- fiche formation ----------
  async function detailView(v) {
    const f = await DB.get("formations", v.id);
    if (!f || f.deleted_at) { U().setView({ name: "formations" }); return []; }
    const its = (await DB.live("formation_items")).filter(i => i.formation_id === f.id).sort((a, b) => (a.position || 0) - (b.position || 0));
    const rerender = () => rerenderF(f.id);
    const by = k => its.filter(i => i.kind === k);
    const vids = by("video"), cons = by("conseil"), protos = by("protocole"), links = by("lien"), notes = by("note"), todos = by("todo");
    const tab = ftab[f.id] || (vids.length || cons.length || protos.length ? "resume" : "docs");
    const st = STATUS[f.status] || STATUS.en_cours;
    const add = kind => U().setView({ name: "formationItem", fid: f.id, kind });
    const tb = (k, l, n) => h("button", { class: "chip" + (tab === k ? " on" : ""), onclick: () => { ftab[f.id] = k; rerender(); } }, l + (n != null ? " " + n : ""));
    const star = c => h("button", { class: "small ghost", title: "À retenir", style: "color:" + (c.starred ? "var(--amber)" : "var(--mut)") + ";font-size:1.1rem", onclick: async () => { c.starred = !c.starred; if (c.starred) c.done = false; await DB.save("formation_items", c); rerender(); } }, c.starred ? "★" : "☆");
    const head = [
      h("button", { class: "small ghost back", onclick: () => U().setView({ name: "formations" }) }, Icon("chevL", 18), "Formation"),
      h("div", { class: "row" }, h("div", {}, h("h2", {}, f.title), h("p", { class: "sub" }, [f.organisme, f.start_date ? "du " + f.start_date : null, f.end_date ? "au " + f.end_date : null].filter(Boolean).join(" · "))),
        h("div", { class: "btns" }, h("span", { class: "pill " + st.c }, st.n), h("button", { class: "small ghost", onclick: () => U().setView({ name: "formationForm", id: f.id }) }, Icon("edit", 18), "Modifier"))),
      f.notes ? h("section", { class: "card" }, bodyText(f.notes)) : null,
      h("div", { class: "chips filter" }, tb("resume", "Résumé"), tb("videos", "Vidéos", vids.length), tb("conseils", "Conseils", cons.length), tb("exos", "Exercices", protos.length), tb("docs", "Documents", links.length), tb("notes", "Notes et tâches", notes.length + todos.length)),
    ];
    let body;
    if (tab === "resume") {
      const hot = cons.filter(c => c.starred && !c.done);
      body = [h("div", { class: "btns wrap" }, h("button", { onclick: quickCapture }, Icon("plus", 18), "Capture rapide"), h("button", { class: "ghost", onclick: () => add("conseil") }, "Conseil"), h("button", { class: "ghost", onclick: () => add("video") }, "Vidéo"), h("button", { class: "ghost", onclick: () => add("protocole") }, "Exercice")),
        h("h3", {}, "À appliquer"), hot.length ? h("section", { class: "card" }, hot.map(c => h("div", { class: "item" }, star(c), h("div", { style: "flex:1;margin-left:8px" }, h("strong", {}, c.title), c.group_name ? h("div", { class: "sub" }, c.group_name) : null),
          h("button", { class: "small ghost", onclick: async () => { c.done = true; c.starred = false; await DB.save("formation_items", c); rerender(); } }, "Fait"))))
          : h("p", { class: "sub" }, "Étoile un conseil (☆) pour qu'il apparaisse ici et sur l'accueil Formation."),
        h("div", { class: "chips" }, h("span", { class: "pill" }, vids.length + " vidéos"), h("span", { class: "pill" }, cons.length + " conseils"), h("span", { class: "pill" }, protos.length + " exercices"), h("span", { class: "pill" }, links.length + " documents"))];
    } else if (tab === "videos") {
      const gs = [...new Set(vids.map(x => x.group_name || "Vidéos"))], cur = ftab[f.id + ":g"] || "";
      const shown = vids.filter(x => !cur || (x.group_name || "Vidéos") === cur);
      body = [h("div", { class: "btns wrap" }, h("button", { onclick: () => add("video") }, Icon("plus", 18), "Ajouter une vidéo (lien Drive)")),
        gs.length > 1 ? h("div", { class: "chips filter" }, h("button", { class: "chip" + (!cur ? " on" : ""), onclick: () => { ftab[f.id + ":g"] = ""; rerender(); } }, "Toutes"), gs.map(g => h("button", { class: "chip" + (cur === g ? " on" : ""), onclick: () => { ftab[f.id + ":g"] = g; rerender(); } }, g))) : null,
        vids.length ? [...new Set(shown.map(x => x.group_name || "Vidéos"))].map(g => [h("h3", {}, g), h("section", { class: "card" }, shown.filter(x => (x.group_name || "Vidéos") === g).map(x => {
          const nc = cons.filter(c => c.ref_id === x.id).length, nm = ((x.data || {}).marks || []).length;
          return h("button", { class: "item btnitem", onclick: () => U().setView({ name: "formationVideo", id: x.id }) },
            h("span", { style: "width:42px;height:42px;border-radius:50%;border:2px solid var(--green);color:var(--green);display:grid;place-items:center;flex:none;margin-right:12px" }, "▶"),
            h("div", { style: "flex:1;min-width:0" }, h("strong", {}, x.title), h("div", { class: "sub" }, [size((x.data || {}).mb), nm ? nm + " repère(s)" : null, nc ? nc + " conseil(s)" : null].filter(Boolean).join(" · ") || "Drive")),
            x.body ? h("span", { class: "pill ok" }, "décrite") : h("span", { class: "pill" }, "à décrire"));
        }))]) : U().empty("book", "Aucune vidéo", "Ajoute le lien Drive d'une vidéo de formation.", null)];
    } else if (tab === "conseils") {
      const q = (ftab[f.id + ":q"] || "").toLowerCase(), list = cons.filter(c => !q || [c.title, c.body, c.group_name].some(t => (t || "").toLowerCase().includes(q)));
      const gs = []; for (const c of list) { const g = c.group_name || "Sans thème"; let x = gs.find(y => y.g === g); if (!x) gs.push(x = { g, list: [] }); x.list.push(c); }
      const s = h("input", { type: "search", placeholder: "Chercher un conseil…", value: ftab[f.id + ":q"] || "" });
      s.addEventListener("change", () => { ftab[f.id + ":q"] = s.value; rerender(); });
      body = [h("div", { class: "btns wrap" }, h("button", { onclick: () => add("conseil") }, Icon("plus", 18), "Nouveau conseil")), s,
        gs.length ? gs.map(x => [h("h3", {}, x.g), h("section", { class: "card" }, x.list.map(c => h("div", { class: "item" }, star(c),
          h("button", { class: "btnitem", style: "flex:1;border:0;background:none;text-align:left;color:inherit;margin-left:8px;padding:0", onclick: () => U().setView({ name: "formationItem", id: c.id, fid: f.id, kind: "conseil" }) },
            h("span", { style: c.done ? "opacity:.6;text-decoration:line-through" : "" }, c.title), c.ref_id && its.find(i => i.id === c.ref_id) ? h("div", { class: "sub" }, "Vidéo : " + its.find(i => i.id === c.ref_id).title) : null))))])
          : U().empty("book", "Aucun conseil", "Note ce que tu veux retenir : une phrase suffit.", null)];
    } else if (tab === "exos") {
      body = [h("div", { class: "btns wrap" }, h("button", { onclick: () => add("protocole") }, Icon("plus", 18), "Nouvel exercice de formation")),
        protos.length ? h("section", { class: "card" }, protos.map(p => { const pr = parseProto(p.body), tot = pr.blocks.reduce((s, b) => s + b.items.length, 0), ck = Object.keys((p.data || {}).checked || {}).length;
          return h("button", { class: "item btnitem", onclick: () => U().setView({ name: "formationProtocol", id: p.id }) }, h("div", { style: "flex:1;min-width:0" }, h("strong", {}, p.title), h("div", { class: "sub" }, pr.blocks.length + " bloc(s) · " + tot + " exercice(s)" + (ck ? " · " + ck + " fait(s)" : ""))),
            (p.data || {}).exId ? h("span", { class: "pill ok" }, "dans mes exercices") : null); }))
          : U().empty("clipboard", "Aucun exercice", "Les protocoles de ton formateur (dribbles, tirs, passes…) arrivent ici.", null)];
    } else if (tab === "docs") {
      const groups = []; for (const i of links) { const g = i.group_name || "Documents"; let x = groups.find(y => y.g === g); if (!x) groups.push(x = { g, list: [] }); x.list.push(i); }
      body = [h("div", { class: "btns wrap" }, h("button", { onclick: () => add("lien") }, Icon("plus", 18), "Document ou lien")),
        groups.map(g => [h("h3", {}, g.g), h("section", { class: "card" }, g.list.map(i => h("div", { class: "item" },
          h("a", { class: "item btnitem", style: "flex:1;border:0;padding:0;text-decoration:none;color:inherit", href: i.url || "#", target: "_blank", rel: "noopener noreferrer" },
            Icon(isFolder(i.url) ? "clipboard" : "book", 20), h("div", { style: "flex:1;min-width:0;margin-left:12px" }, h("strong", {}, i.title), h("div", { class: "sub" }, (isFolder(i.url) ? "Dossier Drive" : host(i.url)) + (i.body ? " · " + i.body.split("\n")[0].slice(0, 80) : "")))),
          h("button", { class: "small ghost", onclick: () => U().setView({ name: "formationItem", id: i.id, fid: f.id, kind: "lien" }) }, Icon("edit", 16)))))]),
        !links.length ? U().empty("book", "Aucun document", "Ajoute un lien Drive.", null) : null];
    } else {
      body = [h("div", { class: "btns wrap" }, h("button", { class: "ghost", onclick: () => add("note") }, "Note"), h("button", { class: "ghost", onclick: () => add("todo") }, "Tâche")),
        todos.length ? [h("h3", {}, "À faire (" + todos.filter(t => t.done).length + "/" + todos.length + ")"), h("section", { class: "card" }, todos.map(t => h("div", { class: "item" },
          h("label", { class: "check", style: "flex:1;margin:0" }, h("input", { type: "checkbox", checked: !!t.done, onchange: async ev => { t.done = ev.target.checked; await DB.save("formation_items", t); rerender(); } }), h("span", { style: t.done ? "text-decoration:line-through;opacity:.6" : "" }, t.title)),
          h("button", { class: "small ghost", onclick: () => U().setView({ name: "formationItem", id: t.id, fid: f.id, kind: "todo" }) }, Icon("edit", 16)))))] : null,
        notes.length ? [h("h3", {}, "Notes"), notes.map(n => h("section", { class: "card" }, h("div", { class: "row tight" }, h("strong", {}, n.title), h("button", { class: "small ghost", onclick: () => U().setView({ name: "formationItem", id: n.id, fid: f.id, kind: "note" }) }, Icon("edit", 16))), bodyText(n.body)))] : null,
        !notes.length && !todos.length ? U().empty("book", "Rien ici", "Une note de cours ou une tâche.", null) : null];
    }
    return [head, body];
  }

  // ---------- fiche vidéo ----------
  async function videoView(v) {
    const it = await DB.get("formation_items", v.id);
    if (!it || it.deleted_at) { U().setView({ name: "formations" }); return []; }
    const all = (await DB.live("formation_items")).filter(i => i.formation_id === it.formation_id);
    const cons = all.filter(i => i.kind === "conseil" && i.ref_id === it.id);
    const rerender = () => U().setView({ name: "formationVideo", id: it.id });
    const data = it.data || {}, marks = (data.marks || []).slice().sort((a, b) => a.s - b.s);
    const toS = t => { const [m, s] = t.split(":").map(Number); return m * 60 + s; };
    const ta = h("textarea", { rows: 5, placeholder: "Description, consignes, ce que montre la vidéo…" }, it.body || "");
    const mt = h("input", { placeholder: "m:ss (ex. 3:10)", style: "max-width:130px", inputmode: "numeric" }), mx = h("input", { placeholder: "Ce qui se passe à ce moment" });
    const ct = h("input", { placeholder: "Un conseil retenu de cette vidéo…" });
    return [
      h("button", { class: "small ghost back", onclick: () => { ftab[it.formation_id] = "videos"; rerenderF(it.formation_id); } }, Icon("chevL", 18), "Vidéos"),
      h("div", { class: "row" }, h("div", {}, h("h2", {}, it.title), h("p", { class: "sub" }, [it.group_name, size(data.mb)].filter(Boolean).join(" · "))),
        h("div", { class: "btns" }, h("a", { class: "btn", href: it.url, target: "_blank", rel: "noopener noreferrer", style: "text-decoration:none" }, "▶ Ouvrir dans Drive"), h("button", { class: "small ghost", onclick: () => U().setView({ name: "formationItem", id: it.id, fid: it.formation_id, kind: "video" }) }, Icon("edit", 18)))),
      h("p", { class: "sub" }, "La vidéo reste sur ton Drive (trop lourde pour l'appli). Ici tu gardes ce qu'elle t'apprend."),
      h("h3", {}, "Description et consignes"), h("section", { class: "card" }, ta, h("button", { class: "small", onclick: async () => { it.body = ta.value.trim() || null; await DB.save("formation_items", it); U().toast("Enregistré."); rerender(); } }, "Enregistrer")),
      h("h3", {}, "Repères dans la vidéo"), h("section", { class: "card" },
        marks.length ? marks.map((m, i) => h("div", { class: "item" }, h("strong", { style: "color:var(--green-hi);min-width:58px" }, Math.floor(m.s / 60) + ":" + String(m.s % 60).padStart(2, "0")), h("div", { style: "flex:1" }, m.t),
          h("button", { class: "small ghost", onclick: async () => { data.marks = marks.filter(x => x !== m); it.data = { ...data }; await DB.save("formation_items", it); rerender(); } }, Icon("trash", 16)))) : h("p", { class: "sub" }, "Note un passage important avec sa minute (3:10 — arrêt du jeu, correction du placement)."),
        h("div", { class: "two" }, mt, mx), h("button", { class: "small ghost", onclick: async () => {
          const t = fmtT(mt.value), x = mx.value.trim(); if (!t || !x) { U().toast("Écris la minute (m:ss) et ce qui s'y passe."); return; }
          it.data = { ...data, marks: [...marks, { s: toS(t), t: x }] }; await DB.save("formation_items", it); rerender(); } }, Icon("plus", 16), "Ajouter le repère")),
      h("h3", {}, "Conseils retenus"), h("section", { class: "card" },
        cons.length ? cons.map(c => h("div", { class: "item" }, h("button", { class: "small ghost", style: "color:" + (c.starred ? "var(--amber)" : "var(--mut)") + ";font-size:1.1rem", onclick: async () => { c.starred = !c.starred; if (c.starred) c.done = false; await DB.save("formation_items", c); rerender(); } }, c.starred ? "★" : "☆"), h("div", { style: "flex:1;margin-left:8px" }, c.title),
          h("button", { class: "small ghost", onclick: async () => { await DB.remove("formation_items", c); rerender(); } }, Icon("trash", 16)))) : h("p", { class: "sub" }, "Aucun conseil pour cette vidéo."),
        ct, h("button", { class: "small ghost", onclick: async () => { const t = ct.value.trim(); if (!t) return; await DB.save("formation_items", { formation_id: it.formation_id, kind: "conseil", title: t, group_name: it.group_name || null, ref_id: it.id, starred: true, position: all.length }); rerender(); } }, Icon("plus", 16), "Ajouter le conseil")),
    ];
  }

  // ---------- fiche exercice de formation (protocole) ----------
  async function protocolView(v) {
    const it = await DB.get("formation_items", v.id);
    if (!it || it.deleted_at) { U().setView({ name: "formations" }); return []; }
    const rerender = () => U().setView({ name: "formationProtocol", id: it.id });
    const data = it.data || {}, checked = { ...(data.checked || {}) }, p = parseProto(it.body);
    const save = async d => { it.data = { ...data, ...d }; await DB.save("formation_items", it); };
    const total = p.blocks.reduce((s, b) => s + b.items.length, 0);
    const ex = data.exId ? await DB.get("exercises", data.exId) : null;
    const inLib = ex && !ex.deleted_at;
    return [
      h("button", { class: "small ghost back", onclick: () => { ftab[it.formation_id] = "exos"; rerenderF(it.formation_id); } }, Icon("chevL", 18), "Exercices"),
      h("div", { class: "row" }, h("div", {}, h("h2", {}, it.title), h("p", { class: "sub" }, Object.keys(checked).length + "/" + total + " faits")),
        h("div", { class: "btns" }, it.url ? h("a", { class: "btn ghost", href: it.url, target: "_blank", rel: "noopener noreferrer", style: "text-decoration:none" }, "Document d'origine") : null, h("button", { class: "small ghost", onclick: () => U().setView({ name: "formationItem", id: it.id, fid: it.formation_id, kind: "protocole" }) }, Icon("edit", 18)))),
      p.intro.length ? h("section", { class: "card" }, p.intro.map(l => h("p", { style: "margin:4px 0" }, l))) : null,
      p.blocks.map((b, bi) => { const n = b.items.filter((_, ii) => checked[bi + "." + ii]).length;
        return h("section", { class: "card" }, h("div", { class: "row tight" }, h("h3", { style: "margin:0" }, b.title), b.items.length ? h("span", { class: "pill" + (n === b.items.length ? " ok" : "") }, n + "/" + b.items.length) : null),
          b.desc.map(d => h("p", { class: "sub", style: "margin:6px 0" }, d)),
          b.items.map((x, ii) => h("label", { class: "check", style: "margin:0;padding:9px 0;border-top:1px solid var(--line2)" }, h("input", { type: "checkbox", checked: !!checked[bi + "." + ii], onchange: async e => { if (e.target.checked) checked[bi + "." + ii] = 1; else delete checked[bi + "." + ii]; await save({ checked }); rerender(); } }), h("span", { style: checked[bi + "." + ii] ? "opacity:.6" : "" }, x))));
      }),
      h("div", { class: "btns wrap" },
        h("button", { onclick: async () => {
          if (inLib) { U().setView({ name: "exerciseForm", id: ex.id }); return; }
          const row = await DB.save("exercises", { title: it.title, kind: data.exkind || "exercice", description: protoText(it), setup: null, coaching_points: null, variants: null, systems: null, material: null, theme: null });
          await save({ exId: row.id }); U().toast("Ajouté à tes exercices : tu peux le choisir dans un bloc de séance."); rerender(); } }, Icon("copy", 18), inLib ? "Voir dans mes exercices ✓" : "Copier dans mes exercices"),
        Object.keys(checked).length ? h("button", { class: "ghost", onclick: async () => { await save({ checked: {} }); rerender(); } }, "Tout décocher") : null)];
  }

  // ---------- formulaires ----------
  async function formationForm(v) {
    const old = v.id ? await DB.get("formations", v.id) : null, key = "f:" + (v.id || "new");
    const d = fdraft[key] || (fdraft[key] = { title: old ? old.title : "", organisme: old ? old.organisme || "" : "", status: old ? old.status : "en_cours", start_date: old ? old.start_date || "" : "", end_date: old ? old.end_date || "" : "", notes: old ? old.notes || "" : "" });
    const bind = (el, k) => { el.addEventListener("input", () => { d[k] = el.value; }); return el; };
    const title = bind(h("input", { value: d.title, placeholder: "ex. BF Jeunes 2026-2027", required: true }), "title");
    const org = bind(h("input", { value: d.organisme, placeholder: "ex. Comité de l'Isère" }), "organisme");
    const status = bind(h("select", {}, Object.entries(STATUS).map(([k, s]) => h("option", { value: k, selected: d.status === k }, s.n))), "status");
    const sd = bind(h("input", { type: "date", value: d.start_date }), "start_date"), ed = bind(h("input", { type: "date", value: d.end_date }), "end_date");
    const notes = bind(h("textarea", { rows: 4, placeholder: "Objectif, lieu, contacts utiles…" }, d.notes), "notes");
    const back = () => { delete fdraft[key]; U().setView(old ? { name: "formation", id: old.id } : { name: "formations" }); };
    return h("form", { class: "card", onsubmit: async e => {
      e.preventDefault();
      const row = { ...(old || {}), title: title.value.trim(), organisme: org.value.trim() || null, status: status.value, start_date: sd.value || null, end_date: ed.value || null, notes: notes.value.trim() || null };
      if (!old) row.position = (await DB.all("formations")).length;
      const s = await DB.save("formations", row); delete fdraft[key]; U().setView({ name: "formation", id: s.id });
    } }, h("h2", {}, old ? "Modifier la formation" : "Nouvelle formation"),
      U().field("Nom", title), h("div", { class: "two" }, U().field("Organisme", org), U().field("Statut", status)), h("div", { class: "two" }, U().field("Début", sd), U().field("Fin", ed)), U().field("Notes", notes),
      h("div", { class: "btns wrap" }, h("button", { type: "submit" }, "Enregistrer"), h("button", { type: "button", class: "ghost", onclick: back }, "Annuler"),
        old ? h("button", { type: "button", class: "ghost danger", onclick: async () => { if (!confirm("Supprimer cette formation et tout ce qu'elle contient ?")) return; for (const i of (await DB.live("formation_items")).filter(i => i.formation_id === old.id)) await DB.remove("formation_items", i); await DB.remove("formations", old); delete fdraft[key]; U().setView({ name: "formations" }); } }, Icon("trash", 18), "Supprimer") : null));
  }

  async function itemForm(v) {
    const old = v.id ? await DB.get("formation_items", v.id) : null, kind = old ? old.kind : v.kind || "lien", key = "i:" + (v.id || "new:" + v.fid + kind);
    const existing = (await DB.live("formation_items")).filter(i => i.formation_id === v.fid);
    const groupsUsed = [...new Set(existing.map(i => i.group_name).filter(Boolean))];
    const d = fdraft[key] || (fdraft[key] = { title: old ? old.title : "", url: old ? old.url || "" : "", group_name: old ? old.group_name || "" : "", body: old ? old.body || "" : "", starred: old ? !!old.starred : kind === "conseil" });
    const bind = (el, k) => { el.addEventListener("input", () => { d[k] = el.value; }); return el; };
    const NAME = { lien: "document ou lien", note: "note", todo: "tâche", video: "vidéo", conseil: "conseil", protocole: "exercice de formation" };
    const PH = { todo: "ex. Préparer ma situation d'intervention", note: "ex. Jeu rapide : points clés", video: "ex. Intervention Ferran — jeu rapide", conseil: "Le conseil à retenir, en une phrase", protocole: "ex. Protocole tirs", lien: "ex. Guide de formation" };
    const title = bind(h(kind === "conseil" ? "textarea" : "input", kind === "conseil" ? { rows: 3, required: true, placeholder: PH.conseil } : { value: d.title, required: true, placeholder: PH[kind] }, kind === "conseil" ? d.title : undefined), "title");
    const hasUrl = kind === "lien" || kind === "video", hasGrp = kind === "lien" || kind === "video" || kind === "conseil" || kind === "protocole";
    const url = bind(h("input", { value: d.url, type: "url", placeholder: "https://drive.google.com/… (colle le lien de partage)" }), "url");
    const grp = bind(h("input", { value: d.group_name, list: "grplist", placeholder: kind === "conseil" ? "ex. Pédagogie, Jeu rapide…" : "ex. Fiches U13 et U15" }), "group_name");
    const proto = kind === "protocole";
    const body = bind(h("textarea", { rows: kind === "note" || proto ? 10 : 4, placeholder: proto ? "# Bloc A\n> consigne du bloc\n- exercice 1\n- exercice 2" : kind === "note" ? "Tes notes de cours…" : kind === "video" ? "Description, consignes de la vidéo…" : "Remarque (facultatif)" }, d.body), "body");
    const star = h("input", { type: "checkbox", id: "fstar", checked: !!d.starred }); star.addEventListener("change", () => { d.starred = star.checked; });
    const back = () => { delete fdraft[key]; U().setView({ name: "formation", id: v.fid }); };
    return h("form", { class: "card", onsubmit: async e => {
      e.preventDefault();
      const row = { ...(old || {}), formation_id: v.fid, kind, title: title.value.trim(), url: hasUrl || proto ? (url.value.trim() || null) : null, group_name: hasGrp ? (grp.value.trim() || null) : null, body: body.value.trim() || null };
      if (kind === "conseil") { row.starred = star.checked; if (row.starred) row.done = false; }
      if (!old) row.position = existing.length ? Math.max(...existing.map(i => i.position || 0)) + 1 : 0;
      await DB.save("formation_items", row); delete fdraft[key]; U().setView({ name: "formation", id: v.fid });
    } }, h("h2", {}, (old ? "Modifier" : "Ajouter") + " — " + NAME[kind]),
      U().field(kind === "conseil" ? "Conseil" : "Titre", title), hasUrl || proto ? U().field("Lien" + (proto ? " du document d'origine (facultatif)" : ""), url) : null,
      hasGrp ? [U().field(kind === "conseil" ? "Thème" : "Rangé dans", grp), h("datalist", { id: "grplist" }, groupsUsed.map(g => h("option", { value: g })))] : null,
      kind === "conseil" ? h("label", { class: "check", for: "fstar" }, star, "À appliquer cette semaine ★") : null,
      U().field(proto ? "Contenu (# bloc, > consigne, - exercice)" : kind === "note" ? "Note" : "Remarque", body),
      h("div", { class: "btns wrap" }, h("button", { type: "submit" }, "Enregistrer"), h("button", { type: "button", class: "ghost", onclick: back }, "Annuler"),
        old ? h("button", { type: "button", class: "ghost danger", onclick: async () => { if (!confirm("Supprimer cet élément ?")) return; await DB.remove("formation_items", old); delete fdraft[key]; U().setView({ name: "formation", id: v.fid }); } }, Icon("trash", 18), "Supprimer") : null));
  }

  Object.assign(window.Views, { formations: listView, formation: detailView, formationForm, formationItem: itemForm, formationVideo: videoView, formationProtocol: protocolView });
})();
