/* Offline recipe app. Data: ./recipes.json and ./images/. */
const VARIANT = "cards"; // "cards" | "list"
const DATA_CANDIDATES = ["./recipes.json"];
const FAV_KEY = "recipe-app:favorites";
const CHECK_KEY = "recipe-app:checked:";
const SERV_KEY = "recipe-app:servings:";
const FILTER_KEY = "recipe-app:filters";
const SORT_KEY = "recipe-app:sort";
const SORT_OPTIONS = [
  { id: "az", label: "A to Z", short: "A to Z" },
  { id: "protein", label: "Most protein", short: "Protein" },
  { id: "calories", label: "Fewest calories", short: "Calories" },
  { id: "quick", label: "Quickest", short: "Quickest" },
  { id: "newest", label: "Newest added", short: "Newest" },
];
const SORT_DEFAULT = "newest";

// Curated from recipe tags. Within a group, picks are OR; across groups, AND.
const FILTER_GROUPS = [
  {
    id: "meal",
    label: "Meal type",
    options: [
      { id: "breakfast", label: "Breakfast", tags: ["breakfast"] },
      { id: "dinner", label: "Lunch & dinner", tags: ["dinner"] },
      { id: "snack", label: "Snack", tags: ["snack", "appetizer"] },
      { id: "dessert", label: "Dessert", tags: ["dessert"] },
      { id: "side", label: "Side", tags: ["side"] },
    ],
  },
  {
    id: "protein",
    label: "Protein",
    options: [
      { id: "chicken", label: "Chicken", tags: ["chicken"] },
      { id: "beef", label: "Beef", tags: ["beef"] },
      { id: "pork", label: "Pork", tags: ["pork"] },
      { id: "seafood", label: "Seafood", tags: ["seafood", "fish", "shrimp", "salmon"] },
      { id: "vegetarian", label: "Vegetarian", tags: ["vegetarian", "vegan"] },
      { id: "eggs", label: "Eggs", tags: ["eggs"] },
    ],
  },
  {
    id: "style",
    label: "Style",
    options: [
      { id: "meal-prep", label: "Meal prep", tags: ["meal prep"] },
      { id: "high-protein", label: "High protein", tags: ["high protein"] },
      { id: "quick", label: "Quick", tags: ["quick", "no cook"] },
    ],
  },
  {
    id: "cuisine",
    label: "Cuisine",
    more: true,
    options: [
      { id: "indian", label: "Indian", tags: ["indian"] },
      { id: "asian", label: "Asian", tags: ["asian", "chinese", "korean", "japanese", "thai"] },
      { id: "mexican", label: "Mexican", tags: ["mexican"] },
      { id: "middle-eastern", label: "Middle Eastern", tags: ["middle eastern"] },
      { id: "jamaican", label: "Jamaican", tags: ["jamaican"] },
    ],
  },
  {
    id: "method",
    label: "Method",
    more: true,
    options: [
      { id: "baking", label: "Baking", tags: ["baking", "bake"] },
      { id: "air-fryer", label: "Air fryer", tags: ["air fryer"] },
      { id: "sheet-pan", label: "Sheet pan", tags: ["sheet pan"] },
      { id: "slow-cooker", label: "Slow cooker", tags: ["slow cooker", "crockpot"] },
      { id: "one-pot", label: "One pot", tags: ["one pot", "instant pot", "pressure cooker"] },
    ],
  },
];
const FILTER_OPTION_IDS = new Set(FILTER_GROUPS.flatMap((g) => g.options.map((o) => o.id)));

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

let recipes = [];
let favs = new Set(loadJson(FAV_KEY, []));
let query = "";
let activeFilters = new Set((loadJson(FILTER_KEY, []) || []).filter((id) => FILTER_OPTION_IDS.has(id)));
let sheetOpen = false;
let draftFilters = new Set();
let openDrop = null;
let sortOpen = false;
let currentSort = loadJson(SORT_KEY, SORT_DEFAULT);
if (!SORT_OPTIONS.some((o) => o.id === currentSort)) currentSort = SORT_DEFAULT;
let route = { name: "browse" };
try {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
} catch (e) {}

const QUICK_FILTERS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "dinner", label: "Dinner" },
  { id: "high-protein", label: "High protein" },
  { id: "meal-prep", label: "Meal prep" },
];
const FILTER_ICON = '<svg class="filter-ico" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 5 21 5 14 13 14 20 10 22 10 13 3 5"/></svg>';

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

// Tag and source display labels. The "from Google Drive" tag shows as "RP books"
// (Dec 11, 2026, 6:11 PM ET). Display only: recipes.json is unchanged, and filtering
// matches on these display tags, so the renamed tag still filters and searches.
const TAG_LABELS = { "from google drive": "RP books" };
function displayTag(t) {
  const key = String(t || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(TAG_LABELS, key) ? TAG_LABELS[key] : t;
}
function displaySource(s) {
  return /^\s*google drive:?\s*$/i.test(String(s || "")) ? "RP books" : s;
}

function normalize(raw) {
  const macros = raw.macros || {};
  return {
    id: raw.id,
    title: raw.title || raw.name || "Untitled",
    tags: Array.isArray(raw.tags) ? raw.tags.map(displayTag) : [],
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
    source: displaySource(raw.source || ""),
    image: raw.image || null,
    image_credit: raw.image_credit || null,
    url: raw.url || null,
    videoNotes: Array.isArray(raw.video_notes) ? raw.video_notes.filter(Boolean) : [],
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
  // qty null or 0 means "no amount given": never print "0 tsp"
  const qty = ing.qty == null || !(Number(ing.qty) > 0) ? null : Number(ing.qty) * factor;
  const grams = ing.grams == null || !(Number(ing.grams) > 0) ? null : Math.round(Number(ing.grams) * factor);
  const unit = ing.unit && ing.unit !== "each" ? ing.unit : "";
  const g = grams != null ? "(" + grams + " g)" : "";
  if (qty != null && unit) {
    const u = (unit === "cup" && qty > 1.02) ? "cups" : unit;
    return (formatQty(qty) + " " + u + (g ? " " + g : "") + " " + ing.item).trim();
  }
  if (qty != null) return (formatQty(qty) + " " + ing.item + (g ? " " + g : "")).trim();
  return ((g ? g + " " : "") + ing.item).trim();
}
// Amount line for the "In this step" box: adds "to taste" / "as needed" when no amount is given
function stepNote(ing) {
  const n = String((ing && ing.note) || "").trim();
  if (!n || /did not name|amount not given|midpoint/i.test(n)) return "";
  return `<span class="ing-note">${escapeHtml(n)}</span>`;
}
function addedLabel(step) {
  return step && step.added ? `<p class="step-added">Added by Recipe Bot, not in the original caption</p>` : "";
}
function videoNoteLabel(step) {
  const n = step && typeof step.video_note === "string" ? step.video_note.trim() : "";
  return n ? `<p class="video-note"><span aria-hidden="true">⚠</span> <span class="sr-only">Video check: </span>${escapeHtml(n)}</p>` : "";
}
function videoNotesBox(r) {
  const list = (r.videoNotes || []).filter(Boolean);
  if (!list.length) return "";
  return `<div class="video-notes" role="note"><span class="video-notes-icon" aria-hidden="true">⚠</span><div>${list.map((t) => `<p>${escapeHtml(t)}</p>`).join("")}</div></div>`;
}
function stepAmount(ing, factor) {
  const base = formatAmount(ing, factor);
  const hasAmt = (ing.qty != null && Number(ing.qty) > 0) || (ing.grams != null && Number(ing.grams) > 0);
  if (hasAmt) return base;
  return base + (/taste/i.test(ing.note || "") ? ", to taste" : ", as needed");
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

function recipeHasOption(r, opt) {
  const tags = r.tags || [];
  return opt.tags.some((t) => tags.includes(t));
}
function optionById(id) {
  for (const group of FILTER_GROUPS) {
    const hit = group.options.find((o) => o.id === id);
    if (hit) return hit;
  }
  return null;
}
function selectedInGroupFrom(group, set) {
  return group.options.filter((o) => set.has(o.id));
}
function selectedInGroup(group) {
  return selectedInGroupFrom(group, activeFilters);
}
function matchesFiltersFrom(r, set) {
  for (const group of FILTER_GROUPS) {
    const sel = selectedInGroupFrom(group, set);
    if (!sel.length) continue;
    if (!sel.some((o) => recipeHasOption(r, o))) return false;
  }
  return true;
}
function matchesFilters(r) {
  return matchesFiltersFrom(r, activeFilters);
}
function setFilters(next) {
  activeFilters = next;
  saveJson(FILTER_KEY, [...activeFilters]);
}
function toggleInSet(set, id) {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function sortId() {
  const id = currentSort;
  if (SORT_OPTIONS.some((o) => o.id === id)) return id;
  return SORT_DEFAULT;
}
function sortValue(r, id) {
  if (id === "az") {
    const t = (r.title || "").trim();
    return t || null;
  }
  if (id === "protein") return r.protein == null ? null : Number(r.protein);
  if (id === "calories") return r.calories == null ? null : Number(r.calories);
  if (id === "quick") {
    if (r.prep == null && r.cook == null) return null;
    return (Number(r.prep) || 0) + (Number(r.cook) || 0);
  }
  if (id === "newest") return r.addedIndex;
  return null;
}
function compareRecipes(a, b) {
  const id = sortId();
  const av = sortValue(a, id);
  const bv = sortValue(b, id);
  const aMiss = av == null || av === "";
  const bMiss = bv == null || bv === "";
  if (aMiss && !bMiss) return 1;
  if (bMiss && !aMiss) return -1;
  let cmp = 0;
  if (!aMiss && !bMiss) {
    if (id === "az") cmp = String(av).localeCompare(String(bv), undefined, { sensitivity: "base" });
    else if (id === "protein" || id === "newest") cmp = bv - av;
    else cmp = av - bv;
  }
  if (cmp) return cmp;
  const titles = String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
  if (titles) return titles;
  return (a.addedIndex || 0) - (b.addedIndex || 0);
}
function currentSortOption() {
  return SORT_OPTIONS.find((o) => o.id === sortId()) || SORT_OPTIONS.find((o) => o.id === SORT_DEFAULT);
}
function sortControl() {
  const cur = currentSortOption();
  const options = SORT_OPTIONS.map((o) => {
    const on = o.id === cur.id;
    return `<button type="button" class="sort-option${on ? " on" : ""}" role="option" data-set-sort="${escapeAttr(o.id)}" aria-selected="${on}">${escapeHtml(o.label)}</button>`;
  }).join("");
  return `<div class="sort-wrap">
    <button type="button" class="sort-btn${cur.id !== SORT_DEFAULT ? " on" : ""}" data-open-sort aria-haspopup="listbox" aria-expanded="${sortOpen}" aria-label="Sort: ${escapeAttr(cur.label)}">
      <span class="sort-btn-kicker">Sort</span>
      <span class="sort-btn-value">${escapeHtml(cur.short)}</span>
      <span class="filter-caret" aria-hidden="true"></span>
    </button>
    ${sortOpen ? `<div class="sort-menu" role="listbox" aria-label="Sort recipes">${options}</div>` : ""}
  </div>`;
}

function filtered(list, { favOnly = false, tags = true } = {}) {
  return list.filter((r) => {
    if (favOnly && !favs.has(r.id)) return false;
    if (tags && !matchesFilters(r)) return false;
    return matchesQuery(r);
  }).sort(compareRecipes);
}

function filterCountsFrom(set, favOnly) {
  const tab = favOnly ? recipes.filter((r) => favs.has(r.id)) : recipes;
  const searched = tab.filter(matchesQuery);
  const counts = {};
  for (const group of FILTER_GROUPS) {
    for (const opt of group.options) {
      counts[opt.id] = searched.filter((r) => {
        if (!recipeHasOption(r, opt)) return false;
        for (const g of FILTER_GROUPS) {
          if (g.id === group.id) continue;
          const sel = selectedInGroupFrom(g, set);
          if (sel.length && !sel.some((o) => recipeHasOption(r, o))) return false;
        }
        return true;
      }).length;
    }
  }
  return counts;
}
function resultCountFrom(set, favOnly) {
  const tab = favOnly ? recipes.filter((r) => favs.has(r.id)) : recipes;
  return tab.filter((r) => matchesFiltersFrom(r, set) && matchesQuery(r)).length;
}

function renderCheckList(group, set, counts, attr) {
  const opts = group.options.filter((o) => set.has(o.id) || (counts[o.id] || 0) > 0);
  if (!opts.length) return `<p class="filter-empty-group">Nothing in this group matches.</p>`;
  return opts.map((o) => {
    const on = set.has(o.id);
    const n = counts[o.id] || 0;
    return `<label class="filter-check${on ? " on" : ""}">
      <input type="checkbox" ${attr}="${escapeAttr(o.id)}" ${on ? "checked" : ""}>
      <span class="filter-check-label">${escapeHtml(o.label)}</span>
      <span class="filter-check-n">${n}</span>
    </label>`;
  }).join("");
}

function renderDropPanel(group, favOnly) {
  const counts = filterCountsFrom(activeFilters, favOnly);
  return `<div class="filter-drop-panel" role="listbox" aria-label="${escapeAttr(group.label)}">
    ${renderCheckList(group, activeFilters, counts, "data-toggle-filter")}
  </div>`;
}

function renderFilterSheet(favOnly) {
  const counts = filterCountsFrom(draftFilters, favOnly);
  const n = resultCountFrom(draftFilters, favOnly);
  const applyLabel = n === 0 ? "No recipes match" : `Show ${n} ${n === 1 ? "recipe" : "recipes"}`;
  const groups = FILTER_GROUPS.map((g) => `
    <section class="filter-sheet-group" aria-labelledby="fs-${g.id}">
      <h3 class="filter-label" id="fs-${g.id}">${escapeHtml(g.label)}</h3>
      ${renderCheckList(g, draftFilters, counts, "data-toggle-draft")}
    </section>`).join("");
  return `<div class="filter-sheet-root">
    <div class="filter-scrim" data-close-filters></div>
    <div class="filter-sheet" role="dialog" aria-modal="true" aria-labelledby="filter-sheet-title" tabindex="-1">
      <div class="filter-sheet-handle" aria-hidden="true"></div>
      <header class="filter-sheet-head">
        <h2 id="filter-sheet-title">Filters</h2>
        <button type="button" class="text-btn" data-clear-draft ${draftFilters.size ? "" : "disabled"}>Clear all</button>
      </header>
      <div class="filter-sheet-body">${groups}</div>
      <footer class="filter-sheet-foot">
        <button type="button" class="filter-apply" data-apply-filters ${n === 0 ? "disabled" : ""}>${escapeHtml(applyLabel)}</button>
      </footer>
    </div>
  </div>`;
}

function filterBar(favOnly) {
  const counts = filterCountsFrom(activeFilters, favOnly);
  const nOn = activeFilters.size;
  const quick = QUICK_FILTERS.map((q) => {
    const on = activeFilters.has(q.id);
    const n = counts[q.id] || 0;
    if (!on && n === 0) return "";
    return `<button type="button" class="filter-quick-chip${on ? " on" : ""}" data-quick="${escapeAttr(q.id)}" aria-pressed="${on}">${escapeHtml(q.label)}</button>`;
  }).join("");
  const drops = FILTER_GROUPS.map((g) => {
    const sel = selectedInGroupFrom(g, activeFilters);
    const open = openDrop === g.id;
    const label = sel.length === 1 ? sel[0].label : g.label;
    return `<div class="filter-drop-wrap">
      <button type="button" class="filter-drop-btn${sel.length ? " on" : ""}" data-open-drop="${escapeAttr(g.id)}" aria-expanded="${open}" aria-haspopup="listbox">
        <span>${escapeHtml(label)}</span>
        ${sel.length > 1 ? `<span class="filter-badge">${sel.length}</span>` : ""}
        <span class="filter-caret" aria-hidden="true"></span>
      </button>
    </div>`;
  }).join("");
  const pills = [...activeFilters].map((id) => {
    const o = optionById(id);
    if (!o) return "";
    return `<button type="button" class="filter-pill" data-remove-filter="${escapeAttr(id)}" aria-label="Remove ${escapeAttr(o.label)} filter">${escapeHtml(o.label)}<span aria-hidden="true">×</span></button>`;
  }).join("");
  const openGroup = FILTER_GROUPS.find((g) => g.id === openDrop);
  return `<div class="filters" aria-label="Filter recipes">
    <div class="filter-toolbar">
      <button type="button" class="filter-open-btn${nOn ? " on" : ""}" data-open-filters aria-haspopup="dialog" aria-expanded="${sheetOpen}">
        ${FILTER_ICON}<span>Filters</span>
        ${nOn ? `<span class="filter-badge">${nOn}</span>` : ""}
      </button>
      ${sortControl()}
      <div class="filter-quick" role="list">${quick}</div>
      <div class="filter-drops">${drops}</div>
    </div>
    ${nOn ? `<div class="filter-applied" aria-label="Applied filters">${pills}<button type="button" class="text-btn filter-clear-all" data-clear-cats>Clear all</button></div>` : ""}
    ${openGroup ? renderDropPanel(openGroup, favOnly) : ""}
  </div>`;
}

function stepIngredients(recipe, step) {
  // New data: step.uses lists the ingredient indexes the instruction uses.
  if (Array.isArray(step.uses)) {
    return step.uses.map((i) => recipe.ingredients[i]).filter(Boolean);
  }
  // Fallback for data without step.uses: full ingredient name in the step text only
  // (no gram-number matching, no single-word matching).
  const text = (step.text || "").toLowerCase();
  return recipe.ingredients.filter((ing) => {
    const item = (ing.item || "").toLowerCase().trim();
    return item.length > 0 && text.includes(item);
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
      const isCup = ing.unit === "cup";
      const re = new RegExp(escapeRe(p) + "\\s*" + escapeRe(ing.unit) + (isCup ? "s?" : "") + "\\b", "g");
      const nq = Number(ing.qty) * factor;
      out = out.replace(re, formatQty(nq) + " " + (isCup && nq > 1.02 ? "cups" : ing.unit));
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
  // Old cook-mode links land on the recipe page (cook mode was removed).
  if (parts[0] === "cook" && parts[1]) return { name: "detail", id: decodeURIComponent(parts[1]), legacyCook: true };
  return { name: "browse" };
}
let listHash = "#/";
function go(hash) {
  location.hash = hash;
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
  if (!list.length) return emptyState(query || activeFilters.size ? "No recipes match those filters." : "No recipes yet.");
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
  if (!list.length) return emptyState(query || activeFilters.size ? "No recipes match those filters." : "No recipes yet.");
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
    ${groups.map((g) => {
      const showSec = groups.length > 1 || (g.section && g.section !== "Ingredients");
      return `<div class="ing-group">
      ${showSec ? `<h4 class="ing-sec">${escapeHtml(g.section)}</h4>` : ""}
      ${g.items.map(({ ing, i }) => {
        const key = ingKey(ing, i);
        const on = checked.has(key);
        const note = ing.note ? `<span class="ing-note">${escapeHtml(ing.note)}</span>` : "";
        return `<label class="ing ${on ? "checked" : ""}">
          <input type="checkbox" data-check="${r.id}" data-ckey="${escapeAttr(key)}" ${on ? "checked" : ""}>
          <span class="ing-text"><span class="ing-amt">${escapeHtml(formatAmount(ing, factor))}</span>${note}</span>
        </label>`;
      }).join("")}
    </div>`;
    }).join("")}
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
  const pool = favOnly ? favs.size : recipes.length;
  const title = favOnly ? "Favorites" : (VARIANT === "list" ? "What are we cooking?" : "Recipes");
  const filtering = !!(query.trim() || activeFilters.size);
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
          ${emptyFav ? "" : filterBar(favOnly)}
        </div>
      </div>
      ${emptyFav ? emptyState("Nothing saved yet. Open a recipe and tap the heart.") : body}
    </main>
    ${tabBar(favOnly ? "favorites" : "browse")}
    ${sheetOpen ? renderFilterSheet(favOnly) : ""}`;
}

function isSearchCredit(c) {
  return !!(c && (c.via === "image search" || c.via === "image-search"));
}
function isStockCreditFlag(c) {
  return !!(c && (c.stock === true || c.stock === "true" || c.stock === "1"));
}
function stockPhotoCredit(r) {
  const c = r && r.image_credit;
  if (!c) return "";
  const search = isSearchCredit(c);
  const stock = isStockCreditFlag(c);
  if (!stock && !search) return "";
  const author = escapeHtml(c.author || "Unknown");
  if (search) {
    const href = (c.source_url || "").trim();
    const name = href
      ? `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${author}</a>`
      : author;
    return `<p class="photo-credit">Photo: ${name}</p>`;
  }
  const license = escapeHtml(c.license || "");
  const href = c.license_url || c.source_url || "";
  const lic = license
    ? (href
        ? `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${license}</a>`
        : license)
    : "";
  return `<p class="photo-credit">Photo: ${author}${lic ? `, ${lic}` : ""}</p>`;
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
        ${stockPhotoCredit(r)}
        <p class="detail-times">${times.join("")}</p>
        <div class="detail-tags">${r.tags.map((t) => `<span class="mini-chip">${escapeHtml(t)}</span>`).join("")}</div>
        ${sourceLink(r)}
        ${macrosBlock(r)}
        ${servingsBar(r)}
        <div class="detail-split">
          ${ingredientList(r)}
          ${stepsList(r)}
        </div>
        ${r.notes ? `<section class="notes"><h3>Notes</h3><p>${escapeHtml(r.notes)}</p></section>` : ""}
      </div>
    </main>
    <div class="home-pill" aria-hidden="true"></div>`;
}

function stepsList(r) {
  if (!r.steps || !r.steps.length) return "";
  const factor = factorFor(r);
  let lastSec = null;
  const items = r.steps.map((step) => {
    const n = step.n || 0;
    const text = scaleStepText(step.text || "", r, factor);
    const used = stepIngredients(r, step);
    const amounts = used.length
      ? `<ul class="step-amts">${used.map((ing) => `<li>${escapeHtml(stepAmount(ing, factor))}${stepNote(ing)}</li>`).join("")}</ul>`
      : "";
    const timer = step.timer_minutes
      ? `<div class="timer" aria-label="Suggested time">${escapeHtml(formatMins(step.timer_minutes))}</div>`
      : "";
    const showSec = step.section && step.section !== lastSec;
    lastSec = step.section || lastSec;
    const sec = showSec ? `<h4 class="step-sec">${escapeHtml(step.section)}</h4>` : "";
    return `<li class="step">
        ${sec}
        <div class="step-row">
          <div class="step-num" aria-hidden="true">${n}</div>
          <div class="step-main">
            <p class="step-text">${escapeHtml(text)}</p>
            ${addedLabel(step)}
            ${videoNoteLabel(step)}
            ${timer}
            ${amounts ? `<div class="amts-block"><p class="amts-label">In this step</p>${amounts}</div>` : ""}
          </div>
        </div>
      </li>`;
  }).join("");
  const scale = Math.abs(factor - 1) >= 1e-9
    ? `<p class="scale-note">Amounts scaled to ${getServings(r)} servings (written for ${r.servings}).</p>`
    : "";
  return `<section class="steps">
    <div class="steps-head"><h3>Instructions</h3></div>
    ${videoNotesBox(r)}
    ${scale}
    <ol class="step-list">${items}</ol>
  </section>`;
}

function sourceLink(r) {
  let url = (r.url || "").trim();
  if (!url) {
    const m = String(r.source || "").match(/https?:\/\/[^\s;,)]+/);
    if (m) url = m[0].replace(/[.]+$/, "");
  }
  if (!url) return sourceBookPill(r);
  let host = "";
  try {
    const u = new URL(url);
    host = u.hostname.replace(/^www\./, "");
    if (/telegram/i.test(host) || /(^|\.)t\.me$/i.test(host)) return "";
  } catch (e) { return ""; }
  const platform = sourcePlatform(host);
  const platName = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube" }[platform] || "";
  return `<a class="src-link" href="${escapeAttr(url)}" target="_blank" rel="noopener" aria-label="Original recipe on ${escapeAttr(platName || host)} (opens in a new tab)">
      <span class="src-ico" aria-hidden="true">${platform ? sourcePlatformIcon(platform) : linkIcon()}</span>
      <span class="src-label">Original recipe</span>
      <span class="src-host">${escapeHtml(host)}</span>
      <span class="src-ext" aria-hidden="true">${externalIcon()}</span>
    </a>`;
}
// RP cookbook credit: recipes from the RP cookbooks show the clean book name in the pill.
// The map from recipe id to clean book name is written into rp-books.js by build_site.py.
// Shown as a pill that is not a link, because no public URL is known for these books.
function sourceBookPill(r) {
  const books = (typeof window !== "undefined" && window.RP_BOOKS) || {};
  const book = Object.prototype.hasOwnProperty.call(books, r.id) ? books[r.id] : "";
  if (!book) return "";
  return `<div class="src-link src-book">
      <span class="src-ico" aria-hidden="true">${bookIcon()}</span>
      <span class="src-label">Original recipe</span>
      <span class="src-host">${escapeHtml(book)}</span>
    </div>`;
}
function bookIcon() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/></svg>`;
}
function sourcePlatform(host) {
  if (/(^|\.)instagram\.com$/i.test(host)) return "instagram";
  if (/(^|\.)tiktok\.com$/i.test(host)) return "tiktok";
  if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(host)) return "youtube";
  return "";
}
function linkIcon() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.5-1.5"/></svg>`;
}
function sourcePlatformIcon(p) {
  if (p === "instagram") return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>`;
  if (p === "tiktok") return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.6 2.2 4.3 4.8 4.6"/></svg>`;
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none"/></svg>`;
}
function externalIcon() {
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>`;
}
function backIcon() {
  return `<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M15.4 4.6 8 12l7.4 7.4 1.4-1.4L10.8 12l6-6z"/></svg>`;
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

function applyScroll(el, y) {
  const top = Math.max(0, Number(y) || 0);
  if (el) el.scrollTop = top;
  window.scrollTo(0, 0);
  if (document.documentElement) document.documentElement.scrollTop = 0;
  if (document.body) document.body.scrollTop = 0;
}

function render() {
  const prevName = (route && route.name) || "browse";
  const prevScreen = document.querySelector("#app .screen");
  const prevScroll = prevScreen ? prevScreen.scrollTop : 0;
  const prevSheet = document.querySelector(".filter-sheet-body");
  const prevSheetScroll = prevSheet ? prevSheet.scrollTop : 0;
  if (prevName === "browse" || prevName === "favorites") {
    render._listScroll = { name: prevName, top: prevScroll };
  }
  route = parseRoute();
  if (route.name === "browse") listHash = "#/";
  else if (route.name === "favorites") listHash = location.hash || "#/favorites";
  const app = document.getElementById("app");
  document.body.dataset.view = route.name;
  document.body.dataset.variant = VARIANT;
  document.body.dataset.sort = sortId();
  if (route.legacyCook && route.id) {
    const clean = "#/r/" + encodeURIComponent(route.id);
    if (location.hash !== clean) {
      location.replace(clean);
      return;
    }
  }
  if (route.name === "favorites") app.innerHTML = renderBrowse(true);
  else if (route.name === "detail") app.innerHTML = renderDetail(findRecipe(route.id));
  else if (route.name === "about") app.innerHTML = renderAbout();
  else app.innerHTML = renderBrowse(false);
  const screen = app.querySelector(".screen");
  const sheetBody = app.querySelector(".filter-sheet-body");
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
  const listView = route.name === "browse" || route.name === "favorites";
  let y = 0;
  if (listView) {
    if (prevName === route.name) y = prevScroll;
    else if (render._listScroll && render._listScroll.name === route.name) y = render._listScroll.top;
    else y = 0;
  }
  applyScroll(screen, y);
  requestAnimationFrame(() => applyScroll(document.querySelector("#app .screen"), y));
  if (listView && prevName === route.name && sheetBody) {
    sheetBody.scrollTop = prevSheetScroll;
  }
  if (sheetOpen) {
    const sheet = app.querySelector(".filter-sheet");
    if (sheet && render._focusSheet) {
      sheet.focus();
      render._focusSheet = false;
    }
    document.body.classList.add("filters-open");
  } else {
    document.body.classList.remove("filters-open");
  }
  const panel = app.querySelector(".filter-drop-panel");
  const dropBtn = openDrop ? app.querySelector(`[data-open-drop="${openDrop}"]`) : null;
  const filters = app.querySelector(".filters");
  if (panel && dropBtn && filters) {
    const fr = filters.getBoundingClientRect();
    const br = dropBtn.getBoundingClientRect();
    const width = panel.offsetWidth;
    let left = br.left - fr.left;
    const max = Math.max(0, fr.width - width);
    if (left > max) left = max;
    if (left < 0) left = 0;
    panel.style.left = Math.round(left) + "px";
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
    // Back from a recipe always returns to the list you came from.
    go(listHash);
    return;
  }

  if (e.target.closest(".sort-menu")) e.stopPropagation();
  const openSort = e.target.closest("[data-open-sort]");
  if (openSort) {
    e.stopPropagation();
    sortOpen = !sortOpen;
    if (typeof openDrop !== "undefined") openDrop = null;
    render();
    return;
  }
  const setSort = e.target.closest("[data-set-sort]");
  if (setSort) {
    e.stopPropagation();
    currentSort = setSort.dataset.setSort;
    if (!SORT_OPTIONS.some((o) => o.id === currentSort)) currentSort = SORT_DEFAULT;
    saveJson(SORT_KEY, currentSort);
    sortOpen = false;
    render();
    return;
  }
  if (e.target.closest(".filter-drop-panel")) e.stopPropagation();
  const openFilters = e.target.closest("[data-open-filters]");
  if (openFilters) {
    e.stopPropagation();
    draftFilters = new Set(activeFilters);
    sheetOpen = true;
    openDrop = null;
    sortOpen = false;
    render._focusSheet = true;
    render();
    return;
  }
  const closeFilters = e.target.closest("[data-close-filters]");
  if (closeFilters) {
    sheetOpen = false;
    draftFilters = new Set();
    render();
    return;
  }
  const applyFilters = e.target.closest("[data-apply-filters]");
  if (applyFilters) {
    if (applyFilters.disabled) return;
    setFilters(new Set(draftFilters));
    sheetOpen = false;
    render();
    return;
  }
  const clearDraft = e.target.closest("[data-clear-draft]");
  if (clearDraft) {
    if (clearDraft.disabled) return;
    draftFilters = new Set();
    render();
    return;
  }
  const quick = e.target.closest("[data-quick]");
  if (quick) {
    setFilters(toggleInSet(activeFilters, quick.dataset.quick));
    render();
    return;
  }
  const dropBtn = e.target.closest("[data-open-drop]");
  if (dropBtn) {
    e.stopPropagation();
    const id = dropBtn.dataset.openDrop;
    openDrop = openDrop === id ? null : id;
    sheetOpen = false;
    sortOpen = false;
    render();
    return;
  }
  const removeFilter = e.target.closest("[data-remove-filter]");
  if (removeFilter) {
    const next = new Set(activeFilters);
    next.delete(removeFilter.dataset.removeFilter);
    setFilters(next);
    render();
    return;
  }
  const clearQ = e.target.closest("[data-clear-q]");
  if (clearQ) {
    query = "";
    render();
    return;
  }
  const clearCats = e.target.closest("[data-clear-cats]");
  if (clearCats) {
    setFilters(new Set());
    draftFilters = new Set();
    sheetOpen = false;
    openDrop = null;
    render();
    return;
  }
  const clearF = e.target.closest("[data-clear-filters]");
  if (clearF) {
    query = "";
    setFilters(new Set());
    draftFilters = new Set();
    sheetOpen = false;
    openDrop = null;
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
}

function onChange(e) {
  const draft = e.target.closest("[data-toggle-draft]");
  if (draft) {
    const id = draft.dataset.toggleDraft;
    if (draft.checked) draftFilters.add(id);
    else draftFilters.delete(id);
    draftFilters = new Set(draftFilters);
    render();
    return;
  }
  const filt = e.target.closest("[data-toggle-filter]");
  if (filt) {
    e.stopPropagation();
    setFilters(toggleInSet(activeFilters, filt.dataset.toggleFilter));
    render();
    return;
  }
  const ck = e.target.closest("[data-check]");
  if (ck) {
    toggleChecked(ck.dataset.check, ck.dataset.ckey);
    const lab = ck.closest(".ing");
    if (lab) lab.classList.toggle("checked", ck.checked);
  }
}

function onDocClick(e) {
  let changed = false;
  if (openDrop && !(e.target.closest && e.target.closest(".filter-drop-wrap"))) {
    openDrop = null;
    changed = true;
  }
  if (sortOpen && !(e.target.closest && e.target.closest(".sort-wrap"))) {
    sortOpen = false;
    changed = true;
  }
  if (changed) render();
}

function onKeydown(e) {
  if (e.key !== "Escape") return;
  if (sheetOpen) {
    sheetOpen = false;
    draftFilters = new Set();
    render();
  } else if (openDrop || sortOpen) {
    openDrop = null;
    sortOpen = false;
    render();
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
      return list.map((raw, i) => { const r = normalize(raw); r.addedIndex = i; return r; });
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("No data");
}

function bootError(err) {
  document.getElementById("app").innerHTML = `${statusBar()}<main class="screen"><div class="empty"><p>Couldn’t load recipes.json.</p><p class="sub">${escapeHtml(String(err.message || err))}</p></div></main>`;
}

document.addEventListener("wheel", (e) => {
  const panel = e.target && e.target.closest && e.target.closest(".sort-menu, .filter-drop-panel, .filter-sheet-body, .filter-sheet-root");
  if (!panel) return;
  const dy = e.deltaY;
  const can = panel.scrollHeight > panel.clientHeight + 1;
  if (can) {
    const atTop = panel.scrollTop <= 0 && dy < 0;
    const atBot = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 1 && dy > 0;
    if (atTop || atBot) e.preventDefault();
  } else {
    e.preventDefault();
  }
}, { passive: false, capture: true });

document.getElementById("app").addEventListener("click", onClick);
document.getElementById("app").addEventListener("change", onChange);
document.addEventListener("click", onDocClick);
document.addEventListener("keydown", onKeydown);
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


function isStockCredit(c) {
  return !!(c && (c.stock === true || c.stock === "true" || c.stock === "1"));
}
function creditItemHtml(c, rec) {
  const title = rec.title || c.title || c.id || "Recipe";
  const author = (c.author || "").trim();
  const license = (c.license || "").trim();
  const licenseUrl = (c.license_url || c.licenseUrl || "").trim();
  const href = (c["source page URL"] || c.source_url || c.source_page_url || "").trim();
  const note = (c.note || "").trim();
  const photoTitle = (c.photo_title || c.photoTitle || "").trim();
  let host = "";
  try { host = href ? new URL(href).hostname.replace(/^www\./, "") : ""; } catch (e) { host = ""; }
  const sourceLink = href
    ? `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(host || "Source")}</a>`
    : "";
  const licBit = license
    ? (licenseUrl
        ? `<a href="${escapeAttr(licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(license)}</a>`
        : escapeHtml(license))
    : "";
  let body = "";
  if (author || license) {
    const tasl = [
      photoTitle ? `“${escapeHtml(photoTitle)}”` : "",
      author ? `photo by ${escapeHtml(author)}` : "",
      licBit,
      sourceLink ? `source: ${sourceLink}` : "",
    ].filter(Boolean).join(", ");
    body = `<p class="credit-by">${tasl}</p>`;
  } else {
    body = `${sourceLink}${note ? `<span class="note">${escapeHtml(note)}</span>` : ""}`;
  }
  if (isWebSearchCredit(c)) {
    body = `<p class="credit-by">Photo from ${escapeHtml(author || host || "the web")}${sourceLink ? `, ${sourceLink}` : ""}</p>`;
  }
  const kind = isWebSearchCredit(c) ? " credit-web" : (isStockCredit(c) ? " credit-stock" : "");
  return `<li class="credit${kind}">
      <h3>${escapeHtml(title)}</h3>
      ${body}
    </li>`;
}
function isWebSearchCredit(c) {
  return !!(c && (c.via === "image search" || c.via === "image-search"));
}
function renderAbout() {
  const credits = window.CREDITS || [];
  const byId = Object.fromEntries(recipes.map((r) => [r.id, r]));
  const stock = credits.filter((c) => isStockCredit(c) && !isWebSearchCredit(c));
  const web = credits.filter(isWebSearchCredit);
  const rest = credits.filter((c) => !isStockCredit(c) && !isWebSearchCredit(c));
  const list = (items) => items.map((c) => creditItemHtml(c, byId[c.id] || {})).join("");
  const stockBlock = stock.length
    ? `<h2 class="credits-heading">Freely licensed stock photos</h2>
      <p class="about-lead">These recipes had no original photo. Each image is free to reuse under the license shown (title, author, source, and license).</p>
      <ul class="credits-list">${list(stock)}</ul>`
    : "";
  const webBlock = web.length
    ? `<h2 class="credits-heading">Photos from around the web</h2>
      <p class="about-lead">These photos came from recipe sites and food blogs found by image search. They are used with credit; rights remain with the original site or photographer.</p>
      <ul class="credits-list">${list(web)}</ul>`
    : "";
  const restBlock = rest.length
    ? `${(stock.length || web.length) ? `<h2 class="credits-heading">Other photo credits</h2>` : ""}
      <ul class="credits-list">${list(rest)}</ul>`
    : ((stock.length || web.length) ? "" : "<ul class='credits-list'><li class='credit'>Credits are still loading.</li></ul>");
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
      ${stockBlock}
      ${webBlock}
      ${restBlock}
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

