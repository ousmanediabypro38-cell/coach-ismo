// Correction orthographique : active celle du clavier (français) sur tous les champs de texte de l'appli.
(function () {
  const NO = /^(url|number|email|password|date|time|datetime-local|tel|checkbox|radio|range|file|color|hidden|submit|button)$/;
  const fix = el => {
    if (el.__sp) return; el.__sp = 1;
    if (el.tagName === "INPUT" && NO.test(el.type || "text")) return;
    if (el.type === "search" || el.classList.contains("nospell")) return;
    el.setAttribute("spellcheck", "true"); el.setAttribute("lang", "fr");
    el.setAttribute("autocorrect", "on");
    if (!el.getAttribute("autocapitalize")) el.setAttribute("autocapitalize", "sentences");
  };
  const scan = root => { if (root.nodeType !== 1) return; if (/^(INPUT|TEXTAREA)$/.test(root.tagName)) fix(root); root.querySelectorAll && root.querySelectorAll("input,textarea").forEach(fix); };
  document.documentElement.setAttribute("lang", "fr");
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(scan); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => scan(document.body));
})();
