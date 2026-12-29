// Envoi privé de la convocation (WhatsApp / SMS), suivi des réponses et relances.
(function () {
  const DB = window.DB, U = () => window.UI, K = () => window.CalUtil;
  const h = (...a) => U().h(...a);
  const HOUR = 3600e3;
  const DELAYS = [6, 10, 12, 24];
  const WIN_FROM = 8, WIN_TO = 21;                       // relances proposées de 8 h à 21 h seulement
  const tab = { add: "" };

  const digits = ph => {
    let d = String(ph || "").trim();
    if (d.startsWith("+")) return d.replace(/\D/g, "");
    d = d.replace(/\D/g, "");
    if (d.startsWith("00")) return d.slice(2);
    if (d.startsWith("0")) return "33" + d.slice(1);
    return d;
  };
  const mask = ph => {
    const s = String(ph || "").replace(/\D/g, "");
    if (s.length < 8) return ph || "";
    const g = s.match(/.{1,2}/g);
    return g.map((x, i) => (i > 0 && i < g.length - 2 ? "••" : x)).join(" ");
  };
  // première heure où une relance est permise : après le délai, et dans la plage 8 h – 21 h
  const nextWindow = ms => {
    const d = new Date(ms), hr = d.getHours();
    if (hr < WIN_FROM) { d.setHours(WIN_FROM, 0, 0, 0); return d.getTime(); }
    if (hr >= WIN_TO) { d.setDate(d.getDate() + 1); d.setHours(WIN_FROM, 0, 0, 0); return d.getTime(); }
    return ms;
  };
  const hm = ms => { const d = new Date(ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const atLabel = (ms, now) => { const a = new Date(ms), b = new Date(now); const same = a.toDateString() === b.toDateString(); const tom = new Date(b); tom.setDate(tom.getDate() + 1);
    return (same ? "" : a.toDateString() === tom.toDateString() ? "demain " : new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(a) + " ") + hm(ms); };
  const ago = ms => { const hh = Math.floor(ms / HOUR); return hh < 1 ? "moins d'1 h" : hh + " h"; };

  async function view(v) {
    const e = await DB.get("events", v.id);
    if (!e || e.deleted_at) { U().setView({ name: "cal" }); return []; }
    const back = () => U().setView({ name: "convoc", id: e.id }), rerender = () => U().setView({ name: "convocSend", id: e.id });
    const [teams, mem, pl, av] = await Promise.all([U().loadTeams(), DB.live("memberships"), DB.live("players"), DB.live("match_availability")]);
    const t = teams.find(x => x.ts.id === e.team_season_id);
    const P = Object.fromEntries(pl.map(p => [p.id, p]));
    const C = e.convoc || {}, sends = C.sends || {}, okMap = C.ok || {}, delay = C.relance_h || 10;
    const mine = Object.fromEntries(av.filter(a => a.event_id === e.id && !a.deleted_at).map(a => [a.player_id, a]));
    const teamMem = mem.filter(m => m.team_season_id === e.team_season_id && P[m.player_id] && !m.deleted_at);
    const ren = new Set(teamMem.filter(m => m.squad === "renfort").map(m => m.player_id));
    const jersey = Object.fromEntries(teamMem.map(m => [m.player_id, m.jersey_number]));
    const saveC = async fn => { const cur = await DB.get("events", e.id); cur.convoc = fn({ ...(cur.convoc || {}) }); await DB.save("events", cur); };

    const head = [h("button", { class: "small ghost back", onclick: back }, Icon("chevL", 18), "Convocation et présences"),
      h("h2", {}, "Envoyer aux convoqués"), h("p", { class: "big" }, (t ? t.team.name : "") + " — " + (e.opponent || "match") + " · " + K().cap(K().dayFmt.format(new Date(e.starts_at))))];
    if (!e.poll_token) return [...head, h("section", { class: "card" }, h("p", { class: "sub" }, "Il faut d'abord créer le lien de réponse."), h("button", { onclick: back }, "Retour à la convocation"))];

    // joueurs concernés : ceux déjà convoqués + ceux ajoutés ici (liste gardée même si l'un répond « absent »)
    const convokedNow = Object.values(mine).filter(a => a.convoked && P[a.player_id]).map(a => a.player_id);
    const raw = [...new Set([...(C.sel || []), ...convokedNow])];
    if (raw.length !== (C.sel || []).length) { await saveC(c => ({ ...c, sel: raw })); }
    const ids = raw.filter(id => P[id]);
    const list = ids.map(id => P[id]).filter(p => !window.Memorial.gone(p, e.starts_at)).sort((a, b) => (jersey[a.id] ?? 999) - (jersey[b.id] ?? 999) || a.first_name.localeCompare(b.first_name));

    const now = Date.now(), d = new Date(e.starts_at);
    const timeTxt = K().hm(e.starts_at).replace(":", "h"), dayTxt = K().dayFmt.format(d);
    const loc = e.home_away === "exterieur" ? "à l'extérieur" : "à domicile";
    const urlFor = p => new URL("reponse.html?t=" + e.poll_token + "&j=" + p.id, location.href).href;
    const meet = C.meetup || K().hm(new Date(d.getTime() - 3600e3).toISOString());
    const msg = p => "Salut " + p.first_name + ", tu es convoqué " + dayTxt + " à " + timeTxt + (e.opponent ? " contre " + e.opponent : "") + ", " + loc + "." + (meet ? " Rendez-vous à " + meet.replace(":", "h") + "." : "") + "\n\nConfirme ici en un clic : " + urlFor(p) + "\n\nCoach Ismo";
    const remind = p => "Salut " + p.first_name + ", je n'ai pas ta réponse pour " + dayTxt + (e.opponent ? " contre " + e.opponent : "") + ". Tu viens ? Confirme ici : " + urlFor(p) + "\n\nCoach Ismo";
    const wa = (p, text) => "https://wa.me/" + digits(p.phone) + "?text=" + encodeURIComponent(text);
    const sms = (p, text) => "sms:+" + digits(p.phone) + "?body=" + encodeURIComponent(text);

    const markSent = async (p, ch) => saveC(c => ({ ...c, sends: { ...(c.sends || {}), [p.id]: { ts: new Date().toISOString(), ch, n: ((c.sends || {})[p.id] || {}).n + 1 || 1 } } }));
    const setPhone = p => {
      const i = h("input", { type: "tel", placeholder: "ex. 06 12 34 56 78", value: p.phone || "" });
      window.Modal.open({ title: "Numéro de " + p.first_name, body: h("div", {}, U().field("Téléphone", i)), actions: [{ label: "Annuler", close: true },
        { label: "Enregistrer", primary: true, close: true, onclick: async () => { const cur = await DB.get("players", p.id); await DB.save("players", { ...cur, phone: i.value.trim() || null }); rerender(); } }] });
    };
    const markOk = async p => { await saveC(c => ({ ...c, ok: { ...(c.ok || {}), [p.id]: new Date().toISOString() } })); rerender(); };

    // état de chaque joueur
    const state = p => {
      const a = mine[p.id], s = sends[p.id];
      if (a && a.source === "lien") return { k: a.status === "present" ? "ok" : a.status === "absent" ? "abs" : "maybe", at: a.answered_at };
      if (okMap[p.id]) return { k: "ok", manual: true, at: okMap[p.id] };
      if (s) { const due = nextWindow(new Date(s.ts).getTime() + delay * HOUR); return { k: now >= due ? "due" : "wait", due, sent: new Date(s.ts).getTime() }; }
      return { k: p.phone ? "new" : "nophone" };
    };
    const S = list.map(p => ({ p, s: state(p) }));
    const cnt = k => S.filter(x => x.s.k === k).length;

    const linkBtn = (href, label, cls, onclick) => h("a", { class: "btnlink " + (cls || ""), href, target: "_blank", rel: "noopener noreferrer", onclick }, label);
    const sendBtns = (p, text, ch1) => [
      linkBtn(wa(p, text), ch1 || "WhatsApp", "small", () => markSent(p, "wa")),
      linkBtn(sms(p, text), "SMS", "small ghost", () => markSent(p, "sms"))];

    const rowOf = ({ p, s }) => {
      const pill = { ok: ["ok", s.manual ? "Confirmé (par toi)" : "Confirmé" + (s.at ? " · " + hm(new Date(s.at).getTime()) : "")], abs: ["bad", "Absent" + (s.at ? " · " + hm(new Date(s.at).getTime()) : "")], maybe: ["warn", "Peut-être"],
        wait: ["", "En attente · envoyé il y a " + ago(now - (s.sent || now))], due: ["warn", "Sans réponse depuis " + ago(now - (s.sent || now))], new: ["", "Pas encore envoyé"], nophone: ["bad", "Numéro manquant"] }[s.k];
      let act;
      if (s.k === "ok" || s.k === "abs" || s.k === "maybe") act = h("span", { class: "sub" }, "rien à faire");
      else if (s.k === "nophone") act = h("button", { class: "small ghost", onclick: () => setPhone(p) }, "Ajouter le numéro");
      else if (s.k === "new") act = sendBtns(p, msg(p));
      else if (s.k === "wait") act = [h("span", { class: "sub" }, "relance possible " + atLabel(s.due, now)), h("button", { class: "small ghost", onclick: () => markOk(p) }, "A confirmé")];
      else if (now >= s.due && (new Date(now).getHours() < WIN_FROM || new Date(now).getHours() >= WIN_TO)) act = h("span", { class: "sub" }, "relance possible " + atLabel(nextWindow(now), now));
      else act = [...sendBtns(p, remind(p), "Relancer"), linkBtn("tel:+" + digits(p.phone), "Appeler", "small ghost"), h("button", { class: "small ghost", onclick: () => markOk(p) }, "A confirmé")];
      if (s.k === "due" && !p.phone) act = h("button", { class: "small ghost", onclick: () => setPhone(p) }, "Ajouter le numéro");
      return h("div", { class: "att-row sheet" },
        h("div", { class: "att-name" }, h("span", { class: "num" }, jersey[p.id] != null ? jersey[p.id] : ""), h("span", {}, p.first_name + (p.last_name ? " " + p.last_name : "")), ren.has(p.id) ? h("span", { class: "pill warn" }, "R3") : null,
          h("span", { class: "sub" }, p.phone ? mask(p.phone) : "pas de numéro"), h("span", { class: "pill " + pill[0] }, pill[1])),
        h("div", { class: "btns wrap" }, act));
    };

    // ajouter un joueur à l'envoi (renfort R3 par exemple) : il est aussi ajouté à la convocation
    const free = teamMem.map(m => P[m.player_id]).filter(p => !ids.includes(p.id) && !window.Memorial.gone(p, e.starts_at)).sort((a, b) => (ren.has(b.id) ? 1 : 0) - (ren.has(a.id) ? 1 : 0) || a.first_name.localeCompare(b.first_name));
    const addSel = h("select", {}, h("option", { value: "" }, "— ajouter un joueur (renfort R3…) —"), free.map(p => h("option", { value: p.id, selected: tab.add === p.id }, p.first_name + (p.last_name ? " " + p.last_name : "") + (ren.has(p.id) ? " (renfort R3)" : ""))));
    addSel.addEventListener("change", () => { tab.add = addSel.value; });
    const addOne = async () => {
      const id = addSel.value; if (!id) { U().toast("Choisis un joueur."); return; }
      const key = "avail:" + e.id + ":" + id, buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(key)), x = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
      const rid = x.slice(0, 8) + "-" + x.slice(8, 12) + "-4" + x.slice(13, 16) + "-8" + x.slice(17, 20) + "-" + x.slice(20, 32), old = await DB.get("match_availability", rid);
      await DB.save("match_availability", { ...(old || {}), id: rid, event_id: e.id, player_id: id, status: "present", convoked: true, source: "coach", answered_at: new Date().toISOString(), deleted_at: null });
      await saveC(c => ({ ...c, sel: [...new Set([...(c.sel || []), id])] })); tab.add = ""; rerender();
    };

    const delaySel = h("select", {}, DELAYS.map(n => h("option", { value: n, selected: n === delay }, n + " h")));
    delaySel.addEventListener("change", async () => { await saveC(c => ({ ...c, relance_h: +delaySel.value })); rerender(); });
    const groupUrl = new URL("reponse.html?t=" + e.poll_token, location.href).href;
    const copyGroup = async () => {
      const text = "Convocation" + (e.opponent ? " contre " + e.opponent : "") + " : regarde la feuille et confirme ta présence ici\n" + groupUrl;
      try { if (navigator.share) { await navigator.share({ text }); return; } } catch (x) { if (x && x.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(text); U().toast("Lien copié : colle-le dans ton groupe."); } catch (x) { U().toast("Copie impossible : " + groupUrl); }
    };

    return [...head,
      h("section", { class: "card" },
        h("div", { class: "chips" }, h("span", { class: "pill" }, list.length + " convoqués"), h("span", { class: "pill ok" }, cnt("ok") + " confirmés"), h("span", { class: "pill bad" }, cnt("abs") + " absents"),
          cnt("maybe") ? h("span", { class: "pill warn" }, cnt("maybe") + " peut-être") : null, h("span", { class: "pill" }, cnt("wait") + " en attente"), h("span", { class: "pill warn" }, cnt("due") + " à relancer"), h("span", { class: "pill" }, (cnt("new") + cnt("nophone")) + " pas encore envoyé")),
        h("div", { class: "btns wrap" }, h("button", { class: "small", onclick: copyGroup }, Icon("upload", 16), "Lien pour le groupe"),
          h("button", { class: "small ghost", onclick: async () => { if (window.AppSync) await window.AppSync(true); rerender(); } }, "Actualiser les réponses")),
        h("div", { class: "field" }, h("label", {}, "Relancer après (de " + WIN_FROM + " h à " + WIN_TO + " h seulement)"), delaySel),
        h("p", { class: "sub" }, "Chaque bouton ouvre la conversation du joueur avec son message déjà écrit : tu n'as qu'à envoyer. Sa réponse arrive ici toute seule quand il appuie sur son lien.")),
      list.length ? h("section", { class: "card" }, S.map(rowOf)) : h("section", { class: "card" }, h("p", { class: "sub" }, "Aucun joueur convoqué pour l'instant. Marque des présents dans la convocation, ou ajoute un joueur ci-dessous.")),
      free.length ? h("section", { class: "card" }, h("div", { class: "btns wrap" }, addSel, h("button", { class: "small", onclick: addOne }, Icon("plus", 16), "Ajouter"))) : null];
  }

  Object.assign(window.Views, { convocSend: view });
})();
