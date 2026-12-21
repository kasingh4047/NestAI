/**
 * MOCK DATA — used only when VITE_USE_MOCK=true.
 * Brands, suppliers and prices are fictional sample values for demonstration.
 * They are not real supplier quotations.
 */

const day = 86400000;
const ago = (days, hours = 0) => new Date(Date.now() - days * day - hours * 3600000).toISOString();

export const SEED_USERS = [
  {
    id: "u-cust-1",
    fullName: "Aarav Mehta",
    email: "customer@nestai.demo",
    mobile: "9876543210",
    password: "Demo@123",
    role: "CUSTOMER",
    city: "Bengaluru",
    active: true,
    createdAt: ago(64),
  },
  {
    id: "u-admin-1",
    fullName: "Nisha Rao",
    email: "admin@nestai.demo",
    mobile: "9811122233",
    password: "Admin@123",
    role: "ADMIN",
    city: "Bengaluru",
    active: true,
    createdAt: ago(240),
  },
  { id: "u-cust-2", fullName: "Kavya Iyer", email: "kavya.iyer@example.com", mobile: "9845012345", password: "x", role: "CUSTOMER", city: "Chennai", active: true, createdAt: ago(12) },
  { id: "u-cust-3", fullName: "Rohan Kapoor", email: "rohan.k@example.com", mobile: "9900112233", password: "x", role: "CUSTOMER", city: "Pune", active: true, createdAt: ago(5) },
  { id: "u-cust-4", fullName: "Sana Qureshi", email: "sana.q@example.com", mobile: "9765432109", password: "x", role: "CUSTOMER", city: "Hyderabad", active: false, createdAt: ago(31) },
  { id: "u-cust-5", fullName: "Vikram Shetty", email: "vikram.s@example.com", mobile: "9988776655", password: "x", role: "CUSTOMER", city: "Mumbai", active: true, createdAt: ago(2) },
];

export const SEED_PROJECTS = [
  {
    id: "p-1",
    ownerId: "u-cust-1",
    name: "My Dream Home",
    location: "Whitefield, Bengaluru",
    locationLat: 12.9698,
    locationLng: 77.7499,
    propertyType: "Apartment",
    description: "3BHK apartment interiors with a warm, modern look and plenty of storage.",
    budget: 850000,
    startDate: ago(-10).slice(0, 10),
    status: "In Progress",
    createdAt: ago(40),
    updatedAt: ago(0, 3),
    rooms: [
      { id: "r-1", name: "Living Room", type: "Living Room", length: 18, width: 14, height: 10, unit: "ft", style: "Modern", colour: "warm-neutrals", budget: 320000 },
      { id: "r-2", name: "Master Bedroom", type: "Bedroom", length: 14, width: 12, height: 10, unit: "ft", style: "Scandinavian", colour: "earthy-greens", budget: 220000 },
      { id: "r-3", name: "Dining", type: "Dining Room", length: 11, width: 10, height: 10, unit: "ft", style: "Contemporary", colour: "warm-neutrals", budget: 120000 },
    ],
  },
  {
    id: "p-2",
    ownerId: "u-cust-1",
    name: "Kitchen Refresh",
    location: "Indiranagar, Bengaluru",
    locationLat: 12.9784,
    locationLng: 77.6408,
    propertyType: "Independent House",
    description: "Replace the old kitchen with a modular layout and better lighting.",
    budget: 380000,
    startDate: ago(-25).slice(0, 10),
    status: "Design Generated",
    createdAt: ago(21),
    updatedAt: ago(1),
    rooms: [{ id: "r-4", name: "Kitchen", type: "Kitchen", length: 12, width: 9, height: 10, unit: "ft", style: "Minimalist", colour: "monochrome", budget: 380000 }],
  },
  {
    id: "p-3",
    ownerId: "u-cust-1",
    name: "Guest Bedroom",
    location: "Whitefield, Bengaluru",
    locationLat: 12.9655,
    locationLng: 77.738,
    propertyType: "Apartment",
    description: "Cosy guest room that doubles as a reading nook.",
    budget: 150000,
    startDate: "",
    status: "Draft",
    createdAt: ago(6),
    updatedAt: ago(6),
    rooms: [],
  },
  {
    id: "p-4",
    ownerId: "u-cust-1",
    name: "Studio Office",
    location: "Koramangala, Bengaluru",
    locationLat: 12.9352,
    locationLng: 77.6245,
    propertyType: "Office",
    description: "Compact home office with acoustic panelling and task lighting.",
    budget: 260000,
    startDate: ago(30).slice(0, 10),
    status: "Design Generated",
    createdAt: ago(55),
    updatedAt: ago(4),
    rooms: [{ id: "r-5", name: "Work Studio", type: "Office", length: 12, width: 10, height: 10, unit: "ft", style: "Industrial", colour: "bold-contrast", budget: 260000 }],
  },
  {
    id: "p-5",
    ownerId: "u-cust-2",
    name: "Seaside Villa",
    location: "ECR, Chennai",
    locationLat: 12.8996,
    locationLng: 80.2209,
    propertyType: "Villa",
    description: "Coastal villa interiors.",
    budget: 2400000,
    startDate: ago(20).slice(0, 10),
    status: "In Progress",
    createdAt: ago(10),
    updatedAt: ago(2),
    rooms: [{ id: "r-6", name: "Great Room", type: "Living Room", length: 24, width: 18, height: 12, unit: "ft", style: "Luxury", colour: "terracotta", budget: 900000 }],
  },
];

export const SEED_DESIGNS = [
  { id: "d-1", projectId: "p-1", roomId: "r-1", title: "Warm Modern Lounge", style: "Modern", palette: "warm-neutrals", mode: "photo", favourite: true, selected: true, createdAt: ago(3), summary: "Low-profile sofa, oak accents and layered warm lighting." },
  { id: "d-2", projectId: "p-1", roomId: "r-1", title: "Sage Retreat", style: "Scandinavian", palette: "earthy-greens", mode: "photo", favourite: false, selected: false, createdAt: ago(3), summary: "Light timber, sage textiles and an airy, uncluttered layout." },
  { id: "d-3", projectId: "p-2", roomId: "r-4", title: "Clean-Line Kitchen", style: "Minimalist", palette: "monochrome", mode: "dimension", favourite: false, selected: true, createdAt: ago(1), summary: "Handle-less cabinets, quartz counters and under-cabinet lighting." },
  { id: "d-4", projectId: "p-4", roomId: "r-5", title: "Loft Workspace", style: "Industrial", palette: "bold-contrast", mode: "dimension", favourite: true, selected: true, createdAt: ago(8), summary: "Black metal shelving, walnut desk and acoustic felt panels." },
];

export const SEED_CATEGORIES = [
  { id: "c-ply", name: "Plywood", active: true },
  { id: "c-lam", name: "Laminates", active: true },
  { id: "c-tile", name: "Tiles", active: true },
  { id: "c-paint", name: "Paints", active: true },
  { id: "c-floor", name: "Flooring", active: true },
  { id: "c-light", name: "Lighting", active: true },
  { id: "c-furn", name: "Furniture", active: true },
  { id: "c-hw", name: "Hardware", active: true },
  { id: "c-wall", name: "Wallpaper", active: true },
  { id: "c-deco", name: "Decorative", active: true },
];

// Store locations (lat/lng) are approximate points in the named localities; the businesses are fictional.
export const SEED_SUPPLIERS = [
  { id: "s-1", name: "Shree Timber & Boards", contactPerson: "Ramesh Gowda", email: "sales@shreetimber.example", phone: "9845000111", address: "12 Mysore Road", city: "Bengaluru", state: "Karnataka", pinCode: "560026", active: true, rating: 4.6, lat: 12.9516, lng: 77.5385, hours: "9:00–20:00, Mon–Sat" },
  { id: "s-2", name: "UrbanBuild Supplies", contactPerson: "Fatima Shaikh", email: "orders@urbanbuild.example", phone: "9820000222", address: "88 LBS Marg", city: "Mumbai", state: "Maharashtra", pinCode: "400070", active: true, rating: 4.3, lat: 19.0726, lng: 72.8845, hours: "10:00–20:30, Mon–Sat" },
  { id: "s-3", name: "Deccan Interiors Mart", contactPerson: "Srinivas Reddy", email: "hello@deccanmart.example", phone: "9849000333", address: "4-1-22 Abids", city: "Hyderabad", state: "Telangana", pinCode: "500001", active: true, rating: 4.1, lat: 17.392, lng: 78.476, hours: "9:30–20:00, Mon–Sat" },
  { id: "s-4", name: "Coromandel Home Store", contactPerson: "Lakshmi Narayanan", email: "trade@coromandel.example", phone: "9840000444", address: "210 Anna Salai", city: "Chennai", state: "Tamil Nadu", pinCode: "600002", active: true, rating: 4.7, lat: 13.0604, lng: 80.2496, hours: "9:00–21:00, all days" },
  { id: "s-5", name: "Pune Décor Depot", contactPerson: "Aditya Kulkarni", email: "info@punedecor.example", phone: "9822000555", address: "56 FC Road", city: "Pune", state: "Maharashtra", pinCode: "411004", active: true, rating: 3.9, lat: 18.5236, lng: 73.841, hours: "10:00–20:00, Mon–Sat" },
  { id: "s-6", name: "Garden City Lights", contactPerson: "Meera Pillai", email: "support@gclights.example", phone: "9886000666", address: "9 Church Street", city: "Bengaluru", state: "Karnataka", pinCode: "560001", active: false, rating: 4.4, lat: 12.9752, lng: 77.6046, hours: "11:00–21:00, all days" },
  { id: "s-7", name: "Whitefield Home Materials", contactPerson: "Anil Kumar", email: "store@whitefieldhome.example", phone: "9845000777", address: "ITPL Main Road, Whitefield", city: "Bengaluru", state: "Karnataka", pinCode: "560066", active: true, rating: 4.5, lat: 12.9698, lng: 77.75, hours: "9:30–20:30, all days" },
  { id: "s-8", name: "Jayanagar Tiles & Paints", contactPerson: "Kavitha Rao", email: "hello@jayanagartiles.example", phone: "9845000888", address: "11th Main, 4th Block, Jayanagar", city: "Bengaluru", state: "Karnataka", pinCode: "560011", active: true, rating: 4.2, lat: 12.925, lng: 77.5938, hours: "9:00–20:00, Mon–Sat" },
  { id: "s-9", name: "Hebbal Interior Hub", contactPerson: "Mohammed Irfan", email: "sales@hebbalhub.example", phone: "9845000999", address: "Outer Ring Road, Hebbal", city: "Bengaluru", state: "Karnataka", pinCode: "560024", active: true, rating: 4.0, lat: 13.0358, lng: 77.597, hours: "10:00–21:00, all days" },
];

// [id, name, brand, categoryId, unit, base price, popularity, specs]
const PRODUCTS = [
  ["pr-1", "BWP Marine Plywood 18 mm", "GreenCore", "c-ply", "sheet", 2250, 96, { Grade: "BWP / IS 710", Thickness: "18 mm", Size: "8 × 4 ft", Core: "Hardwood", Warranty: "25 years" }],
  ["pr-2", "MR Grade Plywood 12 mm", "TimberLine", "c-ply", "sheet", 1380, 81, { Grade: "MR / IS 303", Thickness: "12 mm", Size: "8 × 4 ft", Core: "Poplar", Warranty: "10 years" }],
  ["pr-3", "Decorative Laminate – Oak Matte", "Laminova", "c-lam", "sheet", 950, 92, { Thickness: "1 mm", Size: "8 × 4 ft", Finish: "Suede matte", Texture: "Wood grain" }],
  ["pr-4", "High-Gloss Acrylic Laminate", "Laminova", "c-lam", "sheet", 3200, 64, { Thickness: "1.5 mm", Size: "8 × 4 ft", Finish: "Mirror gloss", Scratch: "Anti-scratch coat" }],
  ["pr-5", "Vitrified Floor Tile 600 × 600", "TerraStone", "c-tile", "sq.ft", 78, 98, { Size: "600 × 600 mm", Finish: "Glazed polished", Thickness: "9 mm", Use: "Floor" }],
  ["pr-6", "Ceramic Wall Tile – Subway White", "TerraStone", "c-tile", "sq.ft", 55, 70, { Size: "75 × 300 mm", Finish: "Gloss", Thickness: "7 mm", Use: "Kitchen & bath walls" }],
  ["pr-7", "Interior Emulsion – Premium Matt", "ColourCraft", "c-paint", "litre", 680, 94, { Finish: "Matt", Coverage: "120–140 sq.ft / litre (2 coats)", VOC: "Low VOC", Washable: "Yes" }],
  ["pr-8", "Texture Paint – Lime Wash", "ColourCraft", "c-paint", "litre", 940, 58, { Finish: "Lime-wash texture", Coverage: "60–80 sq.ft / litre", VOC: "Low VOC", Application: "Brush" }],
  ["pr-9", "Engineered Oak Flooring", "WoodNest", "c-floor", "sq.ft", 310, 77, { Species: "European oak", Thickness: "14 mm", Finish: "UV oil", Installation: "Click-lock" }],
  ["pr-10", "SPC Vinyl Plank – Ash Grey", "WoodNest", "c-floor", "sq.ft", 145, 85, { Core: "Stone-polymer composite", Thickness: "5 mm", Wear_layer: "0.5 mm", Waterproof: "Yes" }],
  ["pr-11", "Rattan Pendant Light", "Lumino", "c-light", "piece", 3450, 73, { Diameter: "45 cm", Material: "Natural rattan", Bulb: "E27, max 40 W", Cable: "1.2 m adjustable" }],
  ["pr-12", "LED Recessed Downlight 12 W", "Lumino", "c-light", "piece", 420, 90, { Power: "12 W", Colour_temp: "3000 K warm", Cutout: "125 mm", Dimmable: "Yes" }],
  ["pr-13", "3-Seater Fabric Sofa", "UrbanForm", "c-furn", "piece", 46500, 88, { Dimensions: "210 × 90 × 82 cm", Frame: "Kiln-dried wood", Fabric: "Performance weave", Warranty: "5 years" }],
  ["pr-14", "Solid Sheesham Coffee Table", "UrbanForm", "c-furn", "piece", 14800, 66, { Dimensions: "110 × 60 × 42 cm", Wood: "Sheesham", Finish: "Natural PU", Storage: "Lower shelf" }],
  ["pr-15", "Soft-Close Hinge (pair)", "HingeMaster", "c-hw", "pair", 340, 87, { Type: "Concealed, clip-on", Opening: "110°", Material: "Nickel-plated steel", Cycles: "50,000" }],
  ["pr-16", "Telescopic Drawer Channel 18\"", "HingeMaster", "c-hw", "pair", 760, 72, { Length: "18 in / 450 mm", Load: "35 kg", Action: "Soft close", Extension: "Full" }],
  ["pr-17", "Botanical Vinyl Wallpaper", "Walltales", "c-wall", "roll", 2850, 61, { Roll_size: "57 sq.ft", Material: "Vinyl on non-woven", Washable: "Scrubbable", Pattern_repeat: "53 cm" }],
  ["pr-18", "Fluted Wall Panel – Walnut", "Artisan Decor", "c-deco", "panel", 1650, 79, { Size: "2700 × 150 mm", Material: "WPC", Finish: "Walnut veneer look", Installation: "Adhesive + clip" }],
  // Room-completing products used by AI design material plans
  ["pr-19", "Italian Marble Tile 800 × 1600", "TerraStone", "c-tile", "sq.ft", 420, 68, { Size: "800 × 1600 mm", Finish: "High gloss", Thickness: "10 mm", Use: "Floor & feature walls" }],
  ["pr-20", "Queen Bed with Hydraulic Storage", "UrbanForm", "c-furn", "piece", 38500, 83, { Size: "Queen, 60 × 78 in", Frame: "Engineered wood", Headboard: "Upholstered", Storage: "Hydraulic lift" }],
  ["pr-21", "Sliding Wardrobe (per running ft)", "UrbanForm", "c-furn", "rft", 4200, 80, { Height: "8 ft", Shutters: "Sliding, soft-close", Carcass: "BWP plywood", Finish: "Laminate" }],
  ["pr-22", "Modular Kitchen Cabinets (per running ft)", "UrbanForm", "c-furn", "rft", 6800, 86, { Includes: "Base + wall units", Carcass: "BWP plywood", Shutters: "Acrylic / laminate", Hardware: "Soft-close" }],
  ["pr-23", "Quartz Countertop 20 mm", "TerraStone", "c-tile", "sq.ft", 520, 74, { Thickness: "20 mm", Edge: "Bullnose", Finish: "Polished", Stain_resistance: "High" }],
  ["pr-24", "6-Seater Dining Set", "UrbanForm", "c-furn", "set", 52000, 71, { Table: "180 × 90 cm, solid wood", Chairs: "6 upholstered", Finish: "Walnut stain", Warranty: "3 years" }],
  ["pr-25", "Study Desk with Storage", "UrbanForm", "c-furn", "piece", 16500, 69, { Dimensions: "140 × 60 × 75 cm", Storage: "3 drawers", Material: "Engineered wood", Cable_management: "Yes" }],
  ["pr-26", "Wall-hung Vanity Unit", "UrbanForm", "c-furn", "piece", 21000, 65, { Width: "80 cm", Basin: "Ceramic, integrated", Material: "Water-resistant HDHMR", Mirror: "Included" }],
  ["pr-27", "Linen Sheer Curtains (per window)", "Artisan Decor", "c-deco", "window", 4800, 76, { Fabric: "Linen blend", Length: "Floor length", Lining: "Unlined", Hardware: "Rod included" }],
  ["pr-28", "Blackout Curtains (per window)", "Artisan Decor", "c-deco", "window", 6200, 78, { Fabric: "Triple-weave blackout", Length: "Floor length", Light_block: "99%", Hardware: "Rod included" }],
  ["pr-29", "Hand-tufted Wool Rug 5 × 8 ft", "Artisan Decor", "c-deco", "piece", 18500, 62, { Size: "5 × 8 ft", Material: "New Zealand wool", Pile: "12 mm", Origin: "Hand-tufted" }],
  ["pr-30", "TV Unit with Wall Panel", "UrbanForm", "c-furn", "piece", 24000, 72, { Width: "7 ft", Panel: "Fluted / laminate", Storage: "Floating drawers", Lighting: "Concealed LED strip" }],
  ["pr-31", "Brass Dome Pendant Light", "Lumino", "c-light", "piece", 7800, 64, { Diameter: "40 cm", Finish: "Brushed brass", Bulb: "E27, max 40 W", Cable: "1.5 m adjustable" }],
  ["pr-32", "Anti-skid Bathroom Floor Tile", "TerraStone", "c-tile", "sq.ft", 68, 75, { Size: "300 × 300 mm", Finish: "Matt anti-skid (R11)", Thickness: "8 mm", Use: "Wet areas" }],
  ["pr-33", "Interior Wall Primer", "ColourCraft", "c-paint", "litre", 240, 70, { Type: "Water-based acrylic", Coverage: "≈100 sq.ft / litre (1 coat)", Drying: "4 hours", VOC: "Low VOC" }],
  // Common sizes and variants people ask the assistants about (added Dec 2026; appended so existing offers keep their prices).
  ["pr-34", "2-Seater Fabric Sofa", "UrbanForm", "c-furn", "piece", 32500, 80, { Dimensions: "150 × 85 × 82 cm", Seats: "2", Frame: "Kiln-dried wood", Fabric: "Performance weave", Warranty: "5 years" }],
  ["pr-35", "L-Shaped Sectional Sofa", "UrbanForm", "c-furn", "piece", 78000, 79, { Dimensions: "270 × 180 × 84 cm", Seats: "5", Chaise: "Left or right", Fabric: "Performance weave", Warranty: "5 years" }],
  ["pr-36", "Leather Recliner Sofa – 3-Seater", "ComfortLine", "c-furn", "piece", 64000, 66, { Dimensions: "205 × 95 × 100 cm", Seats: "3", Recline: "Manual, 2 seats", Upholstery: "Top-grain leather", Warranty: "3 years" }],
  ["pr-37", "King Bed with Hydraulic Storage", "UrbanForm", "c-furn", "piece", 46500, 78, { Size: "King, 72 × 78 in", Frame: "Engineered wood", Headboard: "Upholstered", Storage: "Hydraulic lift" }],
  ["pr-38", "Single Bed with Drawer Storage", "UrbanForm", "c-furn", "piece", 18500, 62, { Size: "Single, 36 × 78 in", Frame: "Engineered wood", Storage: "2 drawers" }],
  ["pr-39", "Double Bed – Solid Sheesham", "WoodNest", "c-furn", "piece", 32000, 64, { Size: "Double, 54 × 75 in", Frame: "Solid sheesham wood", Finish: "Honey matte" }],
  ["pr-40", "Glossy Vitrified Tile 800 × 800", "TerraStone", "c-tile", "sq.ft", 96, 77, { Size: "800 × 800 mm", Finish: "High gloss", Thickness: "9 mm", Use: "Floor" }],
  ["pr-41", "Wooden-Look Plank Tile 200 × 1200", "TerraStone", "c-tile", "sq.ft", 105, 73, { Size: "200 × 1200 mm", Finish: "Matt wood texture", Thickness: "9 mm", Use: "Floor" }],
  ["pr-42", "4-Door Wardrobe with Mirror", "WoodNest", "c-furn", "piece", 58000, 71, { Dimensions: "180 × 60 × 210 cm", Doors: "4 (1 mirrored)", Material: "BWP plywood + laminate", Inside: "Hanging + 6 shelves" }],
  ["pr-43", "2-Door Wardrobe", "WoodNest", "c-furn", "piece", 26000, 68, { Dimensions: "90 × 58 × 200 cm", Doors: "2", Material: "Engineered wood", Inside: "Hanging + 3 shelves" }],
  ["pr-44", "4-Seater Dining Set", "UrbanForm", "c-furn", "set", 31000, 74, { Table: "120 × 75 cm", Chairs: "4 upholstered", Top: "Sheesham veneer" }],
];

const SUPPLIER_FACTORS = { "s-1": 0.97, "s-2": 1.03, "s-3": 0.93, "s-4": 1.08, "s-5": 0.99, "s-6": 1.01, "s-7": 1.02, "s-8": 0.95, "s-9": 1.0 };
const DELIVERY = { "s-1": [350, 3], "s-2": [600, 6], "s-3": [900, 8], "s-4": [450, 4], "s-5": [750, 7], "s-6": [300, 2], "s-7": [250, 2], "s-8": [300, 2], "s-9": [400, 3] };
// Which suppliers stock which categories. (New stores are appended so existing offers keep their prices.)
const STOCKISTS = {
  "c-ply": ["s-1", "s-2", "s-3", "s-5", "s-9"],
  "c-lam": ["s-1", "s-2", "s-3", "s-4", "s-9"],
  "c-tile": ["s-2", "s-3", "s-4", "s-5", "s-8", "s-7"],
  "c-paint": ["s-1", "s-3", "s-4", "s-5", "s-8", "s-7"],
  "c-floor": ["s-2", "s-4", "s-5", "s-7"],
  "c-light": ["s-2", "s-4", "s-6", "s-7", "s-9"],
  "c-furn": ["s-2", "s-4", "s-5", "s-7", "s-9"],
  "c-hw": ["s-1", "s-2", "s-3", "s-5", "s-9"],
  "c-wall": ["s-2", "s-4", "s-5", "s-8"],
  "c-deco": ["s-1", "s-4", "s-5", "s-7"],
};

export const SEED_PRODUCTS = PRODUCTS.map(([id, name, brand, categoryId, unit, basePrice, popularity, specs], i) => ({
  id,
  name,
  brand,
  categoryId,
  unit,
  basePrice,
  popularity,
  specs: Object.fromEntries(Object.entries(specs).map(([k, v]) => [k.replace(/_/g, " "), v])),
  description: `${name} by ${brand}. ${Object.values(specs).slice(0, 2).join(", ")}.`,
  active: i !== 7, // one inactive product to show status handling
  createdAt: ago(120 - i * 3),
}));

export const SEED_OFFERS = SEED_PRODUCTS.flatMap((p, pi) =>
  STOCKISTS[p.categoryId].map((supplierId, si) => {
    // Small deterministic variation so offers differ per product.
    const wobble = 1 + (((pi * 7 + si * 13) % 9) - 4) / 100;
    const price = Math.round(p.basePrice * SUPPLIER_FACTORS[supplierId] * wobble * 100) / 100;
    const [deliveryCharge, deliveryDays] = DELIVERY[supplierId];
    return {
      id: `o-${p.id}-${supplierId}`,
      productId: p.id,
      supplierId,
      unitPrice: price,
      stock: (pi * 37 + si * 53) % 7 === 0 ? 0 : 40 + ((pi * 31 + si * 17) % 260),
      minOrderQty: p.unit === "sq.ft" ? 50 : p.unit === "litre" ? 4 : 1,
      deliveryCharge: p.basePrice > 10000 ? deliveryCharge * 2 : deliveryCharge,
      deliveryDays: deliveryDays + (si % 2),
      updatedAt: ago((pi + si) % 12, si * 2),
    };
  }),
);

// Budget line items: { projectId, productId, offerId, quantity }
export const SEED_BUDGET_ITEMS = [
  { id: "b-1", projectId: "p-1", roomId: "r-1", productId: "pr-1", offerId: "o-pr-1-s-1", quantity: 10 },
  { id: "b-2", projectId: "p-1", roomId: "r-1", productId: "pr-3", offerId: "o-pr-3-s-3", quantity: 8 },
  { id: "b-3", projectId: "p-1", roomId: "r-1", productId: "pr-7", offerId: "o-pr-7-s-3", quantity: 12 },
  { id: "b-4", projectId: "p-1", roomId: "r-1", productId: "pr-13", offerId: "o-pr-13-s-5", quantity: 1 },
  { id: "b-5", projectId: "p-1", roomId: "r-2", productId: "pr-10", offerId: "o-pr-10-s-5", quantity: 185 },
  { id: "b-6", projectId: "p-1", roomId: "r-1", productId: "pr-12", offerId: "o-pr-12-s-2", quantity: 8 },
  { id: "b-7", projectId: "p-2", roomId: "r-4", productId: "pr-2", offerId: "o-pr-2-s-3", quantity: 14 },
  { id: "b-8", projectId: "p-2", roomId: "r-4", productId: "pr-6", offerId: "o-pr-6-s-3", quantity: 90 },
  { id: "b-9", projectId: "p-2", roomId: "r-4", productId: "pr-15", offerId: "o-pr-15-s-3", quantity: 16 },
];

export const SEED_QUOTATIONS = [
  { id: "q-1", projectId: "p-4", reference: "NST-Q-2026-0041", total: 238450, status: "Issued", createdAt: ago(4) },
  { id: "q-2", projectId: "p-1", reference: "NST-Q-2026-0037", total: 512300, status: "Draft", createdAt: ago(9) },
  { id: "q-3", projectId: "p-5", reference: "NST-Q-2026-0036", total: 1984000, status: "Issued", createdAt: ago(11) },
];

export const SEED_ACTIVITY = [
  { id: "a-1", userId: "u-cust-1", type: "design", text: "Generated 2 design concepts for Living Room", projectId: "p-1", at: ago(0, 3) },
  { id: "a-2", userId: "u-cust-1", type: "budget", text: "Updated budget for My Dream Home", projectId: "p-1", at: ago(0, 20) },
  { id: "a-3", userId: "u-cust-1", type: "design", text: "Selected “Clean-Line Kitchen” as preferred design", projectId: "p-2", at: ago(1) },
  { id: "a-5", userId: "u-cust-1", type: "project", text: "Created project Guest Bedroom", projectId: "p-3", at: ago(6) },
];
