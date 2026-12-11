/* Dark mode prototype: Auto (follow phone) / Light / Dark, saved in localStorage "rb-theme". */
(function () {
  var KEY = "rb-theme";
  var ORDER = ["auto", "light", "dark"];
  var LABEL = { auto: "Auto", light: "Light", dark: "Dark" };
  var mq = window.matchMedia("(prefers-color-scheme: dark)");

  function pref() {
    try { var v = localStorage.getItem(KEY); return ORDER.indexOf(v) >= 0 ? v : "auto"; } catch (e) { return "auto"; }
  }
  function resolved(p) { return p === "auto" ? (mq.matches ? "dark" : "light") : p; }
  function apply() {
    var p = pref(), t = resolved(p), el = document.documentElement;
    el.setAttribute("data-theme-pref", p);
    el.setAttribute("data-theme", t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", getComputedStyle(el).getPropertyValue("--bg").trim() || "#F6EFE6");
    var scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute("content", t);
  }
  function icon(p) {
    var a = 'width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (p === "light") return '<svg ' + a + '><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
    if (p === "dark") return '<svg ' + a + '><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    return '<svg ' + a + '><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none"/></svg>';
  }
  function button(onMedia) {
    var p = pref(), next = ORDER[(ORDER.indexOf(p) + 1) % ORDER.length];
    return '<button type="button" class="theme-btn' + (onMedia ? " on-media" : "") + '" data-theme-toggle' +
      ' aria-label="Theme: ' + LABEL[p] + '. Tap to switch to ' + LABEL[next] + '." title="Theme: ' + LABEL[p] + '">' +
      icon(p) + '<span>' + LABEL[p] + '</span></button>';
  }
  function mount() {
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) { b.remove(); });
    var actions = document.querySelector(".top-actions");
    if (actions) { actions.insertAdjacentHTML("afterbegin", button(false)); return; }
    var aboutBack = document.querySelector(".top-row .icon-btn[aria-label='Back']");
    if (aboutBack) { aboutBack.insertAdjacentHTML("beforebegin", button(false)); return; }
    var nav = document.querySelector(".detail-nav");
    if (nav) { nav.insertAdjacentHTML("beforeend", button(true)); }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-theme-toggle]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var p = pref(), next = ORDER[(ORDER.indexOf(p) + 1) % ORDER.length];
    try { localStorage.setItem(KEY, next); } catch (err) {}
    apply(); mount();
    var again = document.querySelector("[data-theme-toggle]");
    if (again) again.focus({ preventScroll: true });
  }, true);
  if (mq.addEventListener) mq.addEventListener("change", function () { apply(); });
  apply();
  function watch() {
  var app = document.getElementById("app");
  new MutationObserver(function () { if (!app.querySelector("[data-theme-toggle]")) mount(); })
    .observe(app, { childList: true });
  mount();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
})();
