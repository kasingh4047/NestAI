/**
 * Indian e-commerce platforms covered by "Shop Online".
 *
 * `search(q)` opens the platform's own search for the item (always real; no scraping).
 * Live prices need each platform's official programme, called from the backend so keys stay secret:
 *   - Amazon.in: Amazon Creators API (Amazon Associates; replaced Product Advertising API 5.0)   - Flipkart: Flipkart Affiliate API
 *   Other platforms have no public product API; they show sample prices plus a real search link.
 * `kind`: marketplace = lists the same branded product; brand = sells its own designs, so its listings are
 * shown as "similar item", never as the same product; b2b = bulk/trade suppliers (MOQ, quotes).
 */
const enc = encodeURIComponent;

export const PLATFORMS = [
  {
    id: "amazon",
    name: "Amazon.in",
    kind: "marketplace",
    color: "#232F3E",
    search: (q) => `https://www.amazon.in/s?k=${enc(q)}`,
    categories: ["Paints", "Hardware", "Lighting", "Decorative", "Furniture", "Wallpaper", "Tiles", "Flooring", "Laminates"],
    liveApi: "Amazon Creators API (Associates account)",
  },
  {
    id: "flipkart",
    name: "Flipkart",
    kind: "marketplace",
    color: "#2874F0",
    search: (q) => `https://www.flipkart.com/search?q=${enc(q)}`,
    categories: ["Furniture", "Lighting", "Decorative", "Hardware", "Paints", "Wallpaper"],
    liveApi: "Flipkart Affiliate API",
  },
  {
    id: "pepperfry",
    name: "Pepperfry",
    kind: "brand",
    color: "#F16521",
    search: (q) => `https://www.pepperfry.com/site_product/search?q=${enc(q)}`,
    categories: ["Furniture", "Lighting", "Decorative", "Wallpaper"],
    liveApi: null,
  },
  {
    id: "woodenstreet",
    name: "Wooden Street",
    kind: "brand",
    color: "#8B5A2B",
    search: (q) => `https://www.woodenstreet.com/search?keyword=${enc(q)}`,
    categories: ["Furniture", "Decorative"],
    liveApi: null,
  },
  {
    id: "ikea",
    name: "IKEA India",
    kind: "brand",
    color: "#0058A3",
    search: (q) => `https://www.ikea.com/in/en/search/?q=${enc(q)}`,
    categories: ["Furniture", "Lighting", "Decorative", "Hardware"],
    liveApi: null,
  },
  {
    id: "homecentre",
    name: "Home Centre",
    kind: "brand",
    color: "#C8102E",
    search: (q) => `https://www.homecentre.in/in/en/search?q=${enc(q)}`,
    categories: ["Furniture", "Decorative", "Lighting"],
    liveApi: null,
  },
  {
    id: "indiamart",
    name: "IndiaMART",
    kind: "b2b",
    color: "#2E3192",
    search: (q) => `https://dir.indiamart.com/search.mp?ss=${enc(q)}`,
    categories: ["Plywood", "Laminates", "Tiles", "Flooring", "Paints", "Hardware", "Wallpaper", "Decorative"],
    liveApi: null,
  },
  {
    id: "moglix",
    name: "Moglix",
    kind: "b2b",
    color: "#D9232D",
    search: (q) => `https://www.moglix.com/search?searchString=${enc(q)}`,
    categories: ["Hardware", "Paints", "Lighting", "Plywood"],
    liveApi: null,
  },
];

export const platformById = (id) => PLATFORMS.find((p) => p.id === id);

export const KIND_LABEL = { marketplace: "Marketplace", brand: "Brand store", b2b: "Bulk / trade" };
