/* Recipe Book service worker. Scope is ./ so this works under a /<repo>/ GitHub Pages path. */
const CACHE = "recipebook-v3";
const PRECACHE = [
  "./",
  "./index.html",
  "./app.js",
  "./app.css",
  "./app-pwa.css",
  "./manifest.webmanifest",
  "./recipes.json",
  "./credits.json",
  "./CREDITS.csv",
  "./.nojekyll",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192-maskable.png",
  "./icons/icon-192.png",
  "./icons/icon-512-maskable.png",
  "./icons/icon-512.png",
  "./images/afghani-palak-paneer-egg-curry.jpg",
  "./images/air-fryer-makhmali-chicken-tikka.jpg",
  "./images/arroz-con-pollo-queso.jpg",
  "./images/banana-cheesecake-protein-pudding.jpg",
  "./images/berries-and-cream-baked-oatmeal.jpg",
  "./images/berry-cheesecake-overnight-oats.jpg",
  "./images/brown-butter-miso-tahini-chocolate-chip-cookies.jpg",
  "./images/buffalo-chicken-rice-bowls.jpg",
  "./images/butter-garlic-chicken.jpg",
  "./images/chai-cookies.jpg",
  "./images/chicken-fajita-fried-rice.jpg",
  "./images/chicken-pad-see-ew.jpg",
  "./images/chile-lemon-rice-bowls.jpg",
  "./images/chimichurri-chicken-fried-rice.jpg",
  "./images/chimichurri-rice-bowls.jpg",
  "./images/chinese-kung-pao-chicken.jpg",
  "./images/chipotle-al-pastor-chicken.jpg",
  "./images/cilantro-lime-rice-bowls.jpg",
  "./images/costco-chicken-korean-chili-noodles.jpg",
  "./images/cream-cheese-chicken.jpg",
  "./images/creamy-butternut-squash-coconut-noodle-soup.jpg",
  "./images/crispy-air-fryer-pakora.jpg",
  "./images/crockpot-mongolian-beef-and-noodles.jpg",
  "./images/cumin-lamb-tofu-noodles.jpg",
  "./images/dandan-ish-noodles.jpg",
  "./images/dhaba-style-paneer-masala.jpg",
  "./images/diet-coke-masala-pops.jpg",
  "./images/double-chocolate-chip-pancake-bites.jpg",
  "./images/easy-chicken-rice-bowls-joshua-weissman.jpg",
  "./images/easy-gulab-jamun.jpg",
  "./images/gajar-ka-halwa-fast.jpg",
  "./images/green-beans-aloo-ki-sabzi.jpg",
  "./images/green-chile-chicken-white-cheddar-mac.jpg",
  "./images/ground-beef-bulgogi-meal-prep.jpg",
  "./images/hidden-vegetable-mac-and-cheese.jpg",
  "./images/high-protein-spicy-chicken-rice.jpg",
  "./images/high-protein-yogurt-bagels.jpg",
  "./images/hoisin-honey-chicken.jpg",
  "./images/honey-onion-tart.jpg",
  "./images/instant-pot-beef-and-broccoli.jpg",
  "./images/instant-shahi-paneer.jpg",
  "./images/italian-sausage-broccoli-pasta.jpg",
  "./images/italian-sausage-gnocchi-soup.jpg",
  "./images/jamaican-jerk-chicken.jpg",
  "./images/jamaican-rice-and-peas.jpg",
  "./images/japanese-chicken-green-onion-rice.jpg",
  "./images/japanese-ground-beef-curry.jpg",
  "./images/kadai-paneer.jpg",
  "./images/kimchi-chicken-cabbage-stir-fry.jpg",
  "./images/korean-beef-and-rice-cakes.jpg",
  "./images/korean-braised-beef.jpg",
  "./images/kung-pao-chicken-at-home.jpg",
  "./images/lahori-chicken-korma.jpg",
  "./images/lemon-braised-chicken-pearl-couscous.jpg",
  "./images/lemon-garlic-turkey-bowls.jpg",
  "./images/loaf-pan-chicken-shawarma.jpg",
  "./images/loaf-pan-chicken.jpg",
  "./images/lower-calorie-shrimp-fried-rice.jpg",
  "./images/marry-me-chicken-pasta.jpg",
  "./images/masala-chai-rusk-tiramisu.jpg",
  "./images/mongolian-ground-beef.jpg",
  "./images/no-bread-semolina-sandwich.jpg",
  "./images/no-masala-moong-dal-khichdi.jpg",
  "./images/okra-and-egg-stir-fry.jpg",
  "./images/one-pan-chicken-shawarma-rice-bowls.jpg",
  "./images/orange-chicken-sauce.jpg",
  "./images/panda-express-super-greens.jpg",
  "./images/parmesan-crusted-tilapia.jpg",
  "./images/peach-jalapeno-glazed-chicken.jpg",
  "./images/peanut-butter-chocolate-chip-baked-oatmeal.jpg",
  "./images/peruvian-chicken-with-green-sauce.jpg",
  "./images/pina-colada-mini-pavlovas.jpg",
  "./images/pumpkin-butter-mochi.jpg",
  "./images/pumpkin-chai-latte-loaf.jpg",
  "./images/pumpkin-pie-baked-oatmeal.jpg",
  "./images/quick-overnight-oats.jpg",
  "./images/roasted-mediterranean-vegetables.jpg",
  "./images/sausage-egg-biscuit-breakfast-casserole.jpg",
  "./images/sheet-pan-chicken-shawarma-bowls.jpg",
  "./images/slow-cooker-french-onion-pasta.jpg",
  "./images/slow-cooker-honey-teriyaki-chicken-rice.jpg",
  "./images/southwest-shrimp-quinoa.jpg",
  "./images/spicy-burst-tomato-pasta-with-chicken-and-kale.jpg",
  "./images/spinach-artichoke-chicken-sausage-orzo.jpg",
  "./images/street-corn-chicken-bowls.jpg",
  "./images/sumac-chicken-and-rice.jpg",
  "./images/sweet-and-sticky-chicken.jpg",
  "./images/sweet-chili-beef-green-bean-bowls.jpg",
  "./images/taco-chicken-potato-bowls.jpg",
  "./images/takikomi-gohan-salmon.jpg",
  "./images/tandoori-salmon.jpg",
  "./images/tarte-tatin-cognac-cream.jpg",
  "./images/teriyaki-salmon-and-kale-sheet-pan.jpg",
  "./images/thirty-minute-sushi-bake.jpg",
  "./images/turkey-meatloaf.jpg",
  "./images/turkey-zucchini-bibimbap.jpg",
  "./images/turkish-ezme.jpg"
];

function toScopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const urls = PRECACHE.map(toScopeUrl);
    await cache.addAll(urls);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      return res;
    } catch (err) {
      if (req.mode === "navigate") {
        const fallback = await caches.match(toScopeUrl("./index.html"));
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
