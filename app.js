/* Offline recipe app. Data: ./recipes.json and ./images/. */
const VARIANT = "cards"; // "cards" | "list"
const DATA_CANDIDATES = ["./recipes.json"];
const FAV_KEY = "recipe-app:favorites";
const CHECK_KEY = "recipe-app:checked:";
const SERV_KEY = "recipe-app:servings:";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

let recipes = [];
let favs = new Set(loadJson(FAV_KEY, []));
let query = "";
let activeTags = new Set();
let route = { name: "browse" };
let awakeHintOn = true;

function loadJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}
function saveJson(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

function normalize(raw) {
  const macros = raw.macros || {};
  return {
    id: raw.id,
    title: raw.title || raw.name || "Untitled",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    servings: Number(raw.servings) || 1,
    prep: raw.prep_minutes ?? raw.prepMinutes ?? null,
    cook: raw.cook_minutes ?? raw.cookMinutes ?? null,
    marinate: raw.marinate_minutes ?? raw.marinateMinutes ?? null,
    calories: firstNum(raw.calories_per_serving, macros.calories),
    protein: firstNum(raw.protein_g_per_serving, macros.protein),
    carbs: firstNum(raw.carbs_g_per_serving, macros.carbs, macros.carbohydrates),
    fat: firstNum(raw.fat_g_per_serving, macros.fat),
    macrosEstimated: !!(raw.macros_estimated ?? macros.estimated),
    ingredients: Array.isArray(raw.ingredients) ? raw.ingredients : [],
    steps: Array.isArray(raw.steps) ? [...raw.steps].sort((a, b) => (a.n || 0) - (b.n || 0)) : [],
    notes: raw.notes || "",
    source: raw.source || "",
    image: raw.image || null,
    url: raw.url || null,
  };
}
function firstNum(...vals) {
  for (const v of vals) {
    if (v == null || v === "") continue;
    const n = Number(v);
    if (!Number.isNaN(n)) return n;
  }
  return null;
}

function formatMins(m) {
  if (m == null) return "";
  if (m < 60) return m + " min";
  const h = Math.floor(m / 60);
  const r = m % 60;
  const hs = h === 1 ? "1 hr" : h + " hr";
  return r ? hs + " " + r + " min" : hs;
}
function totalMins(r) {
  return (r.prep || 0) + (r.cook || 0);
}
function formatQty(n) {
  if (n == null || Number.isNaN(Number(n))) return "";
  let x = Number(n);
  const sign = x < 0 ? "−" : "";
  x = Math.abs(x);
  const fractions = [
    [0, ""], [1 / 8, "⅛"], [1 / 6, "⅙"], [1 / 5, "⅕"], [1 / 4, "¼"], [1 / 3, "⅓"],
    [3 / 8, "⅜"], [2 / 5, "⅖"], [1 / 2, "½"], [3 / 5, "⅗"], [5 / 8, "⅝"], [2 / 3, "⅔"],
    [3 / 4, "¾"], [4 / 5, "⅘"], [5 / 6, "⅚"], [7 / 8, "⅞"],
  ];
  const whole = Math.floor(x + 1e-9);
  const frac = x - whole;
  if (frac < 0.02) return sign + String(whole);
  for (const [v, s] of fractions) {
    if (Math.abs(frac - v) < 0.015) return sign + (whole ? String(whole) : "") + s;
  }
  const d1 = Math.round(x * 10) / 10;
  return sign + (Math.abs(d1 - Math.round(d1)) < 1e-9 ? String(Math.round(d1)) : d1.toFixed(1));
}

function mono(title) {
  const words = String(title || "").replace(/[()]/g, " ").split(/\s+/).filter((w) => w && !/^(and|or|with|the|a|an|of|indoor|oven)$/i.test(w));
  const L = words.map((w) => w[0].toUpperCase());
  if (L.length >= 2) return L[0] + L[L.length - 1];
  return L[0] || "?";
}
function formatAmount(ing, factor) {
  const qty = ing.qty == null ? null : Number(ing.qty) * factor;
  const grams = ing.grams == null ? null : Math.round(Number(ing.grams) * factor);
  const unit = ing.unit && ing.unit !== "each" ? ing.unit : "";
  const g = grams != null ? "(" + grams + " g)" : "";
  if (qty != null && unit) {
    const u = (unit === "cup" && Math.abs(qty - 1) >= 0.02) ? "cups" : unit;
    return (formatQty(qty) + " " + u + (g ? " " + g : "") + " " + ing.item).trim();
  }
  if (qty != null) return (formatQty(qty) + " " + ing.item + (g ? " " + g : "")).trim();
  return ((g ? g + " " : "") + ing.item).trim();
}

function getServings(r) {
  const stored = loadJson(SERV_KEY + r.id, null);
  const n = Number(stored);
  return n > 0 ? n : r.servings;
}
function setServings(r, n) {
  const v = Math.max(1, Math.round(Number(n) || 1));
  saveJson(SERV_KEY + r.id, v);
  return v;
}
function factorFor(r) {
  return getServings(r) / r.servings;
}

function checkedSet(id) {
  return new Set(loadJson(CHECK_KEY + id, []));
}
function toggleChecked(id, key) {
  const s = checkedSet(id);
  if (s.has(key)) s.delete(key);
  else s.add(key);
  saveJson(CHECK_KEY + id, [...s]);
}
function clearChecked(id) {
  saveJson(CHECK_KEY + id, []);
}
function ingKey(ing, i) {
  return (ing.section || "") + "::" + (ing.item || "") + "::" + i;
}

function toggleFav(id) {
  if (favs.has(id)) favs.delete(id);
  else favs.add(id);
  saveJson(FAV_KEY, [...favs]);
  render();
}

function isSourceTag(t) {
  const s = String(t || "").toLowerCase();
  return s === "from telegram" || s === "from instagram";
}

function matchesQuery(r) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const blob = [
    r.title, r.notes, r.source, ...(r.tags || []),
    ...r.ingredients.map((i) => (i.item || "") + " " + (i.note || "")),
  ].join(" ").toLowerCase();
  return blob.includes(q);
}

function filtered(list, { favOnly = false, tags = true } = {}) {
  return list.filter((r) => {
    if (favOnly && !favs.has(r.id)) return false;
    if (tags && activeTags.size) {
      for (const t of activeTags) if (!r.tags.includes(t)) return false;
    }
    return matchesQuery(r);
  });
}

function chipModel(favOnly) {
  const tab = favOnly ? recipes.filter((r) => favs.has(r.id)) : recipes;
  const searched = tab.filter(matchesQuery);
  const tagSet = new Set();
  tab.forEach((r) => r.tags.forEach((t) => tagSet.add(t)));
  const counts = {};
  for (const t of tagSet) {
    counts[t] = searched.filter((r) => {
      for (const s of activeTags) {
        if (s !== t && !r.tags.includes(s)) return false;
      }
      return r.tags.includes(t);
    }).length;
  }
  const tags = [...tagSet]
    .filter((t) => activeTags.has(t) || counts[t] > 0)
    .sort((a, b) => {
      const sa = isSourceTag(a), sb = isSourceTag(b);
      if (sa !== sb) return sa ? 1 : -1;
      return (counts[b] - counts[a]) || a.localeCompare(b);
    });
  return { tags, counts };
}

function stepIngredients(recipe, step) {
  const text = (step.text || "").toLowerCase();
  const stop = new Set(["fresh","large","small","medium","chopped","ground","dried","boneless","skinless","optional","low-fat","light","table","kosher","white","black","and","or","the","with","for","to","of","powder","sauce"]);
  return recipe.ingredients.filter((ing) => {
    const item = (ing.item || "").toLowerCase();
    if (!item) return false;
    if (text.includes(item)) return true;
    const core = item.split("(")[0].trim();
    if (core.length > 4 && text.includes(core)) return true;
    if (ing.grams != null && Number(ing.grams) > 0 && new RegExp("\\b" + Math.round(Number(ing.grams)) + "\\s*g\\b").test(text)) return true;
    const words = core.split(/\s+/).filter((w) => w.length > 3 && !stop.has(w));
    return words.some((w) => new RegExp("\\b" + escapeRe(w) + "\\b").test(text));
  });
}
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function scaleStepText(text, recipe, factor) {
  if (!text || Math.abs(factor - 1) < 1e-9) return text;
  let out = text;
  const ings = [...recipe.ingredients].sort((a, b) => (Number(b.grams) || 0) - (Number(a.grams) || 0));
  for (const ing of ings) {
    if (ing.grams != null && Number(ing.grams) > 0) {
      const g = String(Math.round(Number(ing.grams)));
      const sg = String(Math.round(Number(ing.grams) * factor));
      out = out.replace(new RegExp("\\b" + g + "\\s*g\\b", "g"), sg + " g");
    }
    if (ing.qty == null || !ing.unit || ing.unit === "each") continue;
    const forms = [...new Set([String(ing.qty), formatQty(ing.qty)])];
    for (const p of forms) {
      if (!p) continue;
      const re = new RegExp(escapeRe(p) + "\\s*" + escapeRe(ing.unit) + "\\b", "g");
      out = out.replace(re, formatQty(Number(ing.qty) * factor) + " " + ing.unit);
    }
  }
  return out;
}

function parseRoute() {
  const h = (location.hash || "#/").replace(/^#/, "");
  const parts = h.split("/").filter(Boolean);
  if (parts[0] === "favorites") return { name: "favorites" };
  if (parts[0] === "about" || parts[0] === "credits") return { name: "about" };
  if (parts[0] === "r" && parts[1]) return { name: "detail", id: decodeURIComponent(parts[1]) };
  if (parts[0] === "cook" && parts[1]) {
    return { name: "cook", id: decodeURIComponent(parts[1]), step: Math.max(1, parseInt(parts[2] || "1", 10) || 1) };
  }
  return { name: "browse" };
}
let listHash = "#/";
function go(hash) {
  // Cook-mode moves (step to step, closing cook) replace history so Back never loops into cook.
  const fromCook = location.hash.startsWith("#/cook/");
  if (fromCook) location.replace(hash);
  else location.hash = hash;
}

function findRecipe(id) {
  return recipes.find((r) => r.id === id);
}

function clockHtml() {
  const d = new Date();
  const h = ((d.getHours() + 11) % 12) + 1;
  const m = String(d.getMinutes()).padStart(2, "0");
  return h + ":" + m;
}

function statusBar() {
  return `<header class="statusbar" aria-hidden="true">
    <span class="sb-time">${clockHtml()}</span>
    <span class="sb-icons">
      <svg width="16" height="12" viewBox="0 0 16 12"><path fill="currentColor" d="M1.2 8.2a7.4 7.4 0 0 1 13.6 0l-1.3.8a5.9 5.9 0 0 0-11 0l-1.3-.8zm2.7 1.8a4.3 4.3 0 0 1 8.2 0l-1.3.8a2.8 2.8 0 0 0-5.6 0l-1.3-.8zM8 12a1.3 1.3 0 1 1 0-2.6A1.3 1.3 0 0 1 8 12z"/></svg>
      <svg width="16" height="12" viewBox="0 0 16 12"><path fill="currentColor" d="M0 9h2V6H0v3zm3.5 0h2V4h-2v5zM7 9h2V2H7v7zm3.5 0h2V0h-2v9z"/></svg>
      <span class="sb-batt"><i></i></span>
    </span>
  </header>`;
}

function tabBar(active) {
  return `<nav class="tabbar" aria-label="Main">
    <button type="button" class="tab ${active === "browse" ? "on" : ""}" data-go="#/" aria-current="${active === "browse" ? "page" : "false"}">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5z"/></svg>
      <span>Recipes</span>
    </button>
    <button type="button" class="tab ${active === "favorites" ? "on" : ""}" data-go="#/favorites" aria-current="${active === "favorites" ? "page" : "false"}">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="${favs.size && active !== "favorites" ? "M12 20.3 10.4 18.9C5.4 14.4 2 11.3 2 7.5 2 4.4 4.4 2 7.5 2c1.7 0 3.4.8 4.5 2.1C13.1 2.8 14.8 2 16.5 2 19.6 2 22 4.4 22 7.5c0 3.8-3.4 6.9-8.4 11.4L12 20.3z" : "M16.5 4c-1.7 0-3.3.8-4.5 2.1C10.8 4.8 9.2 4 7.5 4 4.4 4 2 6.4 2 9.5c0 4.1 3.6 7.4 9 12.3l1 0.9 1-.9c5.4-4.9 9-8.2 9-12.3C22 6.4 19.6 4 16.5 4zm-4.4 15.3-.1.1-.1-.1C7.1 15.2 4 12.4 4 9.5 4 7.5 5.5 6 7.5 6c1.5 0 2.9.9 3.4 2.3h2.2C13.6 6.9 15 6 16.5 6 18.5 6 20 7.5 20 9.5c0 2.9-3.1 5.7-7.9 9.8z"}"/></svg>
      <span>Favorites</span>
    </button>
  </nav>
  <div class="home-pill" aria-hidden="true"></div>`;
}

function heartBtn(id, extra = "") {
  const on = favs.has(id);
  return `<button type="button" class="icon-btn heart ${on ? "on" : ""}" data-fav="${id}" aria-label="${on ? "Remove from favorites" : "Add to favorites"}" aria-pressed="${on}">
    <svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="${on ? "M12 21s-6.7-4.3-9.3-8.2C.7 10.1 1.2 6.6 4 5.1 6.2 3.9 8.7 4.4 10 6.2L12 8.5l2-2.3c1.3-1.8 3.8-2.3 6-1.1 2.8 1.5 3.3 5 1.3 7.7C18.7 16.7 12 21 12 21z" : "M12.1 8.6 12 8.7l-.1-.1C10.3 6.4 7.2 5.6 5.1 7.1 3 8.5 2.6 11.2 4.3 13.2 6.4 15.6 12 20.2 12 20.2s5.6-4.6 7.7-7c1.7-2 1.3-4.7-.8-6.1-2.1-1.5-5.2-.7-6.8 1.5zM12 21.3S4.7 16.6 2.4 13.2C.2 10.4.8 6.5 4 4.8c2.5-1.4 5.6-.7 7.2 1.4C12.8 4.1 15.9 3.4 18.4 4.8c3.2 1.7 3.8 5.6 1.6 8.4C17.7 16.6 12 21.3 12 21.3z"}"/></svg>
  </button>`;
}

function chips(tags, counts) {
  if (!tags.length) return "";
  return `<div class="chips" role="list" aria-label="Filter by tag">${tags.map((t) => {
    const on = activeTags.has(t);
    const n = counts[t] || 0;
    return `<button type="button" class="chip ${on ? "on" : ""}" role="listitem" data-tag="${escapeAttr(t)}" aria-pressed="${on}">${escapeHtml(t)}<span class="chip-n">${n}</span></button>`;
  }).join("")}</div>`;
}

function mediaHtml(r, kind) {
  const fill = kind === "detail" ? "detail-hero-fill" : "";
  const fallback = `<div class="${heroClass(r.id)} ${fill}" aria-hidden="true"><span class="hero-letter">${escapeHtml(mono(r.title))}</span></div>`;
  const src = r.image && String(r.image).trim();
  if (!src) return fallback;
  const cls = kind === "detail" ? "detail-img" : "card-img";
  return `<img class="${cls}" src="${escapeAttr(src)}" alt="" loading="lazy" onerror="window.imgFallback&&window.imgFallback(this)">${fallback.replace("<div ", "<div hidden ")}`;
}

function searchBar(placeholder) {
  return `<label class="search">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M15.5 14h-.8l-.3-.3a6.5 6.5 0 1 0-.7.7l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z"/></svg>
    <input type="search" id="q" placeholder="${escapeAttr(placeholder)}" value="${escapeAttr(query)}" autocomplete="off" enterkeyhint="search">
    ${query ? `<button type="button" class="search-clear" data-clear-q aria-label="Clear search">×</button>` : ""}
  </label>`;
}

function metaLine(r) {
  const bits = [];
  const tot = totalMins(r);
  if (tot) bits.push(formatMins(tot));
  bits.push(r.servings + (r.servings === 1 ? " serving" : " servings"));
  if (r.marinate) bits.push("Marinate " + formatMins(r.marinate));
  return bits.join(" · ");
}

const TINTS = ["amber", "rust", "gold", "olive", "cocoa", "slate", "brick", "sand"];
function tintName(id) {
  let h = 0;
  for (const c of String(id || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}
function heroClass(id) {
  return "hero tint-" + tintName(id);
}

function cardGrid(list) {
  if (!list.length) return emptyState(query || activeTags.size ? "No recipes match those filters." : "No recipes yet.");
  return `<div class="grid">${list.map((r) => {
    return `<article class="card" data-open="${r.id}">
      <div class="card-media">${mediaHtml(r, "card")}${heartBtn(r.id, "on-media")}</div>
      <div class="card-body">
        <h2 class="card-title">${escapeHtml(r.title)}</h2>
        <p class="card-meta">${escapeHtml(metaLine(r))}</p>
        ${r.protein != null ? `<p class="card-stat">${Math.round(r.protein)} g protein</p>` : r.calories != null ? `<p class="card-stat">${Math.round(r.calories)} cal</p>` : ""}
      </div>
    </article>`;
  }).join("")}</div>`;
}

function listRows(list) {
  if (!list.length) return emptyState(query || activeTags.size ? "No recipes match those filters." : "No recipes yet.");
  return `<div class="rows">${list.map((r) => {
    const right = [];
    if (totalMins(r)) right.push(formatMins(totalMins(r)));
    if (r.protein != null) right.push(Math.round(r.protein) + " g protein");
    return `<article class="row" data-open="${r.id}">
      <div class="row-main">
        <h2 class="row-title">${escapeHtml(r.title)}</h2>
        <p class="row-tags">${escapeHtml((r.tags.filter((t) => !isSourceTag(t)).slice(0, 3).join(" · ")) || metaLine(r))}</p>
      </div>
      <div class="row-side">
        <p class="row-stat">${escapeHtml(right.join(" · "))}</p>
        ${heartBtn(r.id)}
      </div>
    </article>`;
  }).join("")}</div>`;
}

function emptyState(msg) {
  return `<div class="empty"><p>${escapeHtml(msg)}</p></div>`;
}

function macrosBlock(r) {
  const items = [];
  if (r.calories != null) items.push(["Cal", Math.round(r.calories), ""]);
  if (r.protein != null) items.push(["Protein", formatMacro(r.protein), "g"]);
  if (r.carbs != null) items.push(["Carbs", formatMacro(r.carbs), "g"]);
  if (r.fat != null) items.push(["Fat", formatMacro(r.fat), "g"]);
  if (!items.length) return "";
  const est = r.macrosEstimated ? `<span class="macro-est">estimated</span>` : "";
  return `<section class="macros" aria-label="Nutrition per serving">
    <div class="macros-head"><h3>Per serving</h3>${est}</div>
    <div class="macros-row">${items.map(([l, v, u]) => `<div class="macro"><div class="macro-val">${v}<span class="macro-unit">${u}</span></div><div class="macro-lab">${l}</div></div>`).join("")}</div>
  </section>`;
}
function formatMacro(n) {
  return Number.isInteger(n) || Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
}

function ingredientList(r) {
  const factor = factorFor(r);
  const checked = checkedSet(r.id);
  const groups = [];
  for (const [i, ing] of r.ingredients.entries()) {
    const sec = ing.section || "Ingredients";
    if (!groups.length || groups[groups.length - 1].section !== sec) groups.push({ section: sec, items: [] });
    groups[groups.length - 1].items.push({ ing, i });
  }
  return `<section class="ings">
    <div class="ings-head">
      <h3>Ingredients</h3>
      <button type="button" class="text-btn" data-clear-check="${r.id}">Clear checks</button>
    </div>
    ${groups.map((g) => `<div class="ing-group">
      <h4 class="ing-sec">${escapeHtml(g.section)}</h4>
      ${g.items.map(({ ing, i }) => {
        const key = ingKey(ing, i);
        const on = checked.has(key);
        const note = ing.note ? `<span class="ing-note">${escapeHtml(ing.note)}</span>` : "";
        return `<label class="ing ${on ? "checked" : ""}">
          <input type="checkbox" data-check="${r.id}" data-ckey="${escapeAttr(key)}" ${on ? "checked" : ""}>
          <span class="ing-text"><span class="ing-amt">${escapeHtml(formatAmount(ing, factor))}</span>${note}</span>
        </label>`;
      }).join("")}
    </div>`).join("")}
  </section>`;
}

function servingsBar(r) {
  const s = getServings(r);
  return `<div class="servings" aria-label="Servings">
    <span class="serv-lab">Servings</span>
    <div class="serv-ctrl">
      <button type="button" class="serv-btn" data-serv="${r.id}" data-delta="-1" aria-label="Fewer servings">−</button>
      <span class="serv-num" aria-live="polite">${s}</span>
      <button type="button" class="serv-btn" data-serv="${r.id}" data-delta="1" aria-label="More servings">+</button>
    </div>
    ${s !== r.servings ? `<span class="serv-note">Scaled from ${r.servings}</span>` : `<span class="serv-note">as written</span>`}
  </div>`;
}

function renderBrowse(favOnly) {
  const list = filtered(recipes, { favOnly });
  const { tags, counts } = chipModel(favOnly);
  const pool = favOnly ? favs.size : recipes.length;
  const title = favOnly ? "Favorites" : (VARIANT === "list" ? "What are we cooking?" : "Recipes");
  const filtering = !!(query.trim() || activeTags.size);
  let sub;
  if (favOnly && !favs.size && !filtering) sub = "Tap a heart to save a recipe.";
  else if (filtering) sub = list.length + " of " + pool + (pool === 1 ? " recipe" : " recipes");
  else sub = pool + (pool === 1 ? " recipe" : " recipes") + (favOnly ? " saved" : " · offline");
  const body = VARIANT === "list" ? listRows(list) : cardGrid(list);
  const emptyFav = favOnly && !favs.size && !filtering;
  return `${statusBar()}
    <main class="screen ${VARIANT === "list" ? "is-list" : "is-cards"}">
      <div class="top">
        <div class="top-row">
          <div>
            <h1>${escapeHtml(title)}</h1>
            <p class="sub">${escapeHtml(sub)}</p>
          </div>
          <div class="top-actions">
            ${filtering ? `<button type="button" class="text-btn clear-filters" data-clear-filters>Clear</button>` : ""}
            <button type="button" class="about-btn" data-go="#/about">About</button>
          </div>
        </div>
        <div class="top-sticky">
          ${searchBar(favOnly ? "Search favorites" : "Search recipes, tags, ingredients")}
          ${emptyFav ? "" : chips(tags, counts)}
        </div>
      </div>
      ${emptyFav ? emptyState("Nothing saved yet. Open a recipe and tap the heart.") : body}
    </main>
    ${tabBar(favOnly ? "favorites" : "browse")}`;
}

function renderDetail(r) {
  if (!r) return renderMissing();
  const img = mediaHtml(r, "detail");
  const times = [];
  if (r.prep) times.push(`<span>Prep ${escapeHtml(formatMins(r.prep))}</span>`);
  if (r.cook) times.push(`<span>Cook ${escapeHtml(formatMins(r.cook))}</span>`);
  if (r.marinate) times.push(`<span>Marinate ${escapeHtml(formatMins(r.marinate))}</span>`);
  return `${statusBar()}
    <main class="screen detail">
      <div class="detail-hero ${r.image || VARIANT === "cards" ? "" : "is-slim"}">
        ${img}
        <div class="detail-nav">
          <button type="button" class="icon-btn on-media" data-back aria-label="Back">${backIcon()}</button>
          ${heartBtn(r.id)}
        </div>
      </div>
      <div class="detail-body">
        <h1>${escapeHtml(r.title)}</h1>
        <p class="detail-times">${times.join("")}</p>
        <div class="detail-tags">${r.tags.map((t) => `<span class="mini-chip">${escapeHtml(t)}</span>`).join("")}</div>
        ${macrosBlock(r)}
        ${servingsBar(r)}
        ${ingredientList(r)}
        ${sourceLink(r)}
        ${r.notes ? `<section class="notes"><h3>Notes</h3><p>${escapeHtml(r.notes)}</p></section>` : ""}
      </div>
    </main>
    ${r.steps && r.steps.length ? `<div class="cta-bar">
      <button type="button" class="cta" data-go="#/cook/${encodeURIComponent(r.id)}/1">Start cooking</button>
    </div>` : ""}
    <div class="home-pill" aria-hidden="true"></div>`;
}

function sourceLink(r) {
  let url = (r.url || "").trim();
  if (!url) {
    const m = String(r.source || "").match(/https?:\/\/[^\s;,)]+/);
    if (m) url = m[0].replace(/[.]+$/, "");
  }
  if (!url) return "";
  let host = "";
  try {
    const u = new URL(url);
    host = u.hostname.replace(/^www\./, "");
    if (/telegram/i.test(host) || /(^|\.)t\.me$/i.test(host)) return "";
  } catch (e) { return ""; }
  return `<a class="src-link" href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer">View original recipe<span>${escapeHtml(host)}</span></a>`;
}
function homeIcon() {
  return `<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 3 2 12h3v8h5v-6h4v6h5v-8h3z"/></svg>`;
}
function backIcon() {
  return `<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M15.4 4.6 8 12l7.4 7.4 1.4-1.4L10.8 12l6-6z"/></svg>`;
}

function renderCook(r, stepN) {
  if (!r || !r.steps.length) return renderMissing();
  const n = Math.min(Math.max(1, stepN), r.steps.length);
  const step = r.steps[n - 1];
  const factor = factorFor(r);
  const used = stepIngredients(r, step);
  const text = scaleStepText(step.text || "", r, factor);
  const prev = n > 1 ? `#/cook/${encodeURIComponent(r.id)}/${n - 1}` : "";
  const next = n < r.steps.length ? `#/cook/${encodeURIComponent(r.id)}/${n + 1}` : "";
  const amounts = used.length
    ? `<ul class="step-amts">${used.map((ing) => `<li>${escapeHtml(formatAmount(ing, factor))}</li>`).join("")}</ul>`
    : "";
  const timer = step.timer_minutes
    ? `<div class="timer" aria-label="Suggested time">${escapeHtml(formatMins(step.timer_minutes))}</div>`
    : "";
  return `${statusBar()}
    <div class="cook">
      <div class="cook-top">
        <button type="button" class="icon-btn" data-go="#/r/${encodeURIComponent(r.id)}" aria-label="Close cook mode">${backIcon()}</button>
        <div class="cook-prog">
          <span>Step ${n} of ${r.steps.length}</span>
          <div class="prog" aria-hidden="true"><i style="width:${(n / r.steps.length) * 100}%"></i></div>
        </div>
        <button type="button" class="icon-btn" data-go="${listHash}" aria-label="All recipes">${homeIcon()}</button>
      </div>
      ${awakeHintOn ? `<p class="awake-hint" role="note">The screen will stay on while you cook. <button type="button" class="text-btn" data-dismiss-awake>Got it</button></p>` : ""}
      <div class="cook-body">
        ${step.section ? `<p class="cook-sec">${escapeHtml(step.section)}</p>` : ""}
        <p class="cook-step">${escapeHtml(text)}</p>
        ${timer}
        ${amounts ? `<div class="amts-block"><h3>In this step</h3>${amounts}</div>` : ""}
        ${factor !== 1 ? `<p class="scale-note">Amounts scaled to ${getServings(r)} servings (written for ${r.servings}).</p>` : ""}
      </div>
      <div class="cook-nav">
        <button type="button" class="btn-back" ${prev ? `data-go="${prev}"` : "disabled"}>Back</button>
        ${next
          ? `<button type="button" class="btn-next" data-go="${next}">Next</button>`
          : `<button type="button" class="btn-next" data-go="#/r/${encodeURIComponent(r.id)}">Done</button>`}
      </div>
      <div class="cook-exit">
        <button type="button" class="text-btn" data-go="${listHash}">Exit to all recipes</button>
      </div>
    </div>
    <div class="home-pill" aria-hidden="true"></div>`;
}

function renderMissing() {
  return `${statusBar()}<main class="screen"><div class="empty"><p>That recipe isn’t in the book.</p><button type="button" class="cta" data-go="#/">Back to recipes</button></div></main>${tabBar("browse")}`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function escapeAttr(s) {
  return escapeHtml(s);
}

function render() {
  route = parseRoute();
  if (route.name === "browse") listHash = "#/";
  else if (route.name === "favorites") listHash = location.hash || "#/favorites";
  const app = document.getElementById("app");
  document.body.dataset.view = route.name;
  document.body.dataset.variant = VARIANT;
  if (route.name === "favorites") app.innerHTML = renderBrowse(true);
  else if (route.name === "detail") app.innerHTML = renderDetail(findRecipe(route.id));
  else if (route.name === "cook") app.innerHTML = renderCook(findRecipe(route.id), route.step);
  else if (route.name === "about") app.innerHTML = renderAbout();
  else app.innerHTML = renderBrowse(false);
  if (window.syncWakeLock) window.syncWakeLock(route.name === "cook");
  const q = $("#q", app);
  if (q) {
    q.addEventListener("input", () => {
      query = q.value;
      const pos = q.selectionStart;
      render();
      const nq = $("#q");
      if (nq) {
        nq.focus();
        nq.setSelectionRange(pos, pos);
      }
    });
  }
}

function onClick(e) {
  const fav = e.target.closest("[data-fav]");
  if (fav) {
    e.preventDefault();
    e.stopPropagation();
    toggleFav(fav.dataset.fav);
    return;
  }
  const open = e.target.closest("[data-open]");
  if (open) {
    go("#/r/" + encodeURIComponent(open.dataset.open));
    return;
  }
  const goBtn = e.target.closest("[data-go]");
  if (goBtn) {
    go(goBtn.getAttribute("data-go"));
    return;
  }
  const back = e.target.closest("[data-back]");
  if (back) {
    // Back from a recipe always returns to the list you came from, never into cook mode.
    go(listHash);
    return;
  }
  const tag = e.target.closest("[data-tag]");
  if (tag) {
    const t = tag.dataset.tag;
    if (activeTags.has(t)) activeTags.delete(t);
    else activeTags.add(t);
    render();
    return;
  }
  const clearQ = e.target.closest("[data-clear-q]");
  if (clearQ) {
    query = "";
    render();
    return;
  }
  const clearF = e.target.closest("[data-clear-filters]");
  if (clearF) {
    query = "";
    activeTags = new Set();
    render();
    return;
  }
  const serv = e.target.closest("[data-serv]");
  if (serv) {
    const r = findRecipe(serv.dataset.serv);
    if (r) setServings(r, getServings(r) + Number(serv.dataset.delta));
    render();
    return;
  }
  const clr = e.target.closest("[data-clear-check]");
  if (clr) {
    clearChecked(clr.dataset.clearCheck);
    render();
    return;
  }
  const awake = e.target.closest("[data-dismiss-awake]");
  if (awake) {
    awakeHintOn = false;
    render();
    return;
  }
}

function onChange(e) {
  const ck = e.target.closest("[data-check]");
  if (ck) {
    toggleChecked(ck.dataset.check, ck.dataset.ckey);
    const lab = ck.closest(".ing");
    if (lab) lab.classList.toggle("checked", ck.checked);
  }
}

async function loadData() {
  let lastErr;
  const candidates = ["./recipes.json", ...(typeof DATA_CANDIDATES !== "undefined" ? DATA_CANDIDATES : [])];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(url + " → " + res.status);
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.recipes || [];
      return list.map(normalize);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("No data");
}

function bootError(err) {
  document.getElementById("app").innerHTML = `${statusBar()}<main class="screen"><div class="empty"><p>Couldn’t load recipes.json.</p><p class="sub">${escapeHtml(String(err.message || err))}</p></div></main>`;
}

document.getElementById("app").addEventListener("click", onClick);
document.getElementById("app").addEventListener("change", onChange);
window.addEventListener("hashchange", render);

window.imgFallback = function (el) {
  el.style.display = "none";
  const p = el.nextElementSibling;
  if (p) p.removeAttribute("hidden");
  const h = el.closest(".detail-hero");
  if (h) h.classList.remove("is-slim");
};

loadData()
  .then((list) => {
    recipes = list;
    
    render();
    setInterval(() => {
      const t = $(".sb-time");
      if (t) t.textContent = clockHtml();
    }, 15000);
  })
  .catch(bootError);


function renderAbout() {
  const credits = window.CREDITS || [];
  const byId = Object.fromEntries(recipes.map((r) => [r.id, r]));
  const items = credits.map((c) => {
    const rec = byId[c.id] || {};
    const title = rec.title || c.id || "Recipe";
    const href = (c["source page URL"] || c.source_page_url || "").trim();
    const note = (c.note || "").trim();
    const host = (() => { try { return href ? new URL(href).hostname.replace(/^www\./, "") : ""; } catch (e) { return ""; } })();
    const link = href
      ? `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(host || href)}</a>`
      : "";
    return `<li class="credit">
      <h3>${escapeHtml(title)}</h3>
      ${link}
      ${note ? `<span class="note">${escapeHtml(note)}</span>` : ""}
    </li>`;
  }).join("");
  return `${statusBar()}
    <main class="screen">
      <div class="top">
        <div class="top-row">
          <div>
            <h1>About</h1>
            <p class="sub">Photo credits</p>
          </div>
          <button type="button" class="icon-btn" data-go="#/" aria-label="Back">${backIcon()}</button>
        </div>
      </div>
      <p class="about-lead">Photos are saved on your device as you view them, so recipes you have already opened still work offline. Credit for each image is listed below. A machine-readable copy is also in <a href="./CREDITS.csv">CREDITS.csv</a>.</p>
      <ul class="credits-list">${items || "<li class='credit'>Credits are still loading.</li>"}</ul>
    </main>
    ${tabBar("browse")}`;
}

(function loadCredits() {
  fetch("./credits.json", { cache: "no-store" })
    .then((res) => res.ok ? res.json() : [])
    .then((rows) => {
      window.CREDITS = Array.isArray(rows) ? rows : [];
      if ((location.hash || "").replace(/^#/, "").split("/").filter(Boolean)[0] === "about") render();
    })
    .catch(() => { window.CREDITS = []; });
})();

(function wakeLock() {
  let lock = null;
  async function release() {
    if (!lock) return;
    try { await lock.release(); } catch (e) {}
    lock = null;
  }
  async function request() {
    if (!("wakeLock" in navigator)) return;
    try { lock = await navigator.wakeLock.request("screen"); }
    catch (e) { lock = null; }
  }
  window.syncWakeLock = function (on) {
    if (on) request();
    else release();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && window.syncWakeLock) {
      const h = location.hash || "";
      if (h.indexOf("#/cook/") === 0) window.syncWakeLock(true);
    }
  });
})();
