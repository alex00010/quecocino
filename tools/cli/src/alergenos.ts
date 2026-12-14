/**
 * Alérgenos del Reglamento (UE) 1169/2011, Anexo II, detectados por palabras clave.
 * Es una ayuda («puede contener»), no sustituye al etiquetado legal.
 */
import type { Receta } from "./tipos.js";

export interface Alergeno {
  id: string;
  es: string;
  en: string;
}

export const ALERGENOS: Alergeno[] = [
  { id: "gluten", es: "gluten", en: "gluten" },
  { id: "crustaceos", es: "crustáceos", en: "crustaceans" },
  { id: "huevo", es: "huevo", en: "eggs" },
  { id: "pescado", es: "pescado", en: "fish" },
  { id: "cacahuete", es: "cacahuete", en: "peanuts" },
  { id: "soja", es: "soja", en: "soy" },
  { id: "lacteos", es: "lácteos", en: "milk" },
  { id: "frutos-cascara", es: "frutos de cáscara", en: "tree nuts" },
  { id: "apio", es: "apio", en: "celery" },
  { id: "mostaza", es: "mostaza", en: "mustard" },
  { id: "sesamo", es: "sésamo", en: "sesame" },
  { id: "sulfitos", es: "sulfitos", en: "sulphites" },
  { id: "altramuces", es: "altramuces", en: "lupin" },
  { id: "moluscos", es: "moluscos", en: "molluscs" },
];

/** Palabras (sin acentos, minúsculas) → alérgeno. Se buscan como palabra o inicio de palabra. */
const CLAVES: Record<string, string[]> = {
  gluten: [
    "trigo", "harina", "semola", "cuscus", "pasta", "espagueti", "macarron", "fideo", "lasana", "pan", "pan rallado",
    "panko", "galleta", "bizcocho", "hojaldre", "masa quebrada", "cerveza", "seitan", "cebada", "malta", "centeno",
    "avena", "espelta", "kamut", "bulgur", "obleas", "tapas de empanada", "picatostes",
    "wheat", "flour", "semolina", "couscous", "bread", "breadcrumbs", "barley", "rye", "oats", "beer", "spaghetti",
  ],
  crustaceos: [
    "gamba", "langostino", "camaron", "cigala", "langosta", "bogavante", "cangrejo", "centollo", "percebe", "carabinero",
    "shrimp", "prawn", "lobster", "crab",
  ],
  huevo: ["huevo", "yema", "clara de huevo", "claras", "merengue", "mayonesa", "egg", "yolk", "mayonnaise", "meringue"],
  pescado: [
    "pescado", "atun", "bonito", "merluza", "bacalao", "salmon", "anchoa", "boqueron", "sardina", "caballa", "lubina",
    "dorada", "rape", "corvina", "lenguado", "surimi", "fumet", "salsa de pescado", "salsa worcestershire", "salsa perrins", "salsa inglesa",
    "fish", "tuna", "cod", "anchovy", "sardine", "worcestershire",
  ],
  cacahuete: ["cacahuete", "mani", "peanut"],
  soja: ["soja", "soya", "tofu", "tempeh", "miso", "edamame", "shoyu", "tamari", "soy"],
  lacteos: [
    "leche", "nata", "crema", "crema de leche", "crema agria", "crema mexicana", "manteca", "mantequilla", "queso", "parmesano", "mozzarella", "feta", "requeson", "ricota",
    "mascarpone", "yogur", "kefir", "suero de leche", "ghee", "dulce de leche", "cuajada", "manteca de vaca",
    "milk", "cream", "butter", "cheese", "yogurt", "buttermilk", "whey",
  ],
  "frutos-cascara": [
    "almendra", "avellana", "nuez", "nueces", "anacardo", "pistacho", "pecana", "pacana", "macadamia", "marcona",
    "turron", "mazapan", "almond", "hazelnut", "walnut", "cashew", "pistachio", "pecan",
  ],
  apio: ["apio", "apionabo", "celery", "celeriac"],
  mostaza: ["mostaza", "mustard"],
  sesamo: ["sesamo", "ajonjoli", "tahini", "tahina", "gomasio", "sesame"],
  sulfitos: ["vino", "vinagre", "cava", "sidra", "jerez", "orejones", "pasas", "uvas pasas", "wine", "vinegar", "raisins"],
  altramuces: ["altramuz", "altramuces", "chocho", "tarwi", "lupin"],
  moluscos: [
    "mejillon", "almeja", "berberecho", "ostra", "vieira", "calamar", "sepia", "pulpo", "chipiron", "caracol", "navaja",
    "salsa de ostras", "mussel", "clam", "oyster", "squid", "octopus", "scallop", "snail",
  ],
};

/** Expresiones que parecen un alérgeno pero no lo son: se quitan antes de buscar. */
const EXCEPCIONES: RegExp[] = [
  /\bleche de (coco|almendras?|avena|arroz|soja)\b/g, // la de almendra/soja la cazan sus propias palabras
  /\bnuez moscada\b/g,
  /\b(coconut|oat|rice) milk\b/g,
  /\bnutmeg\b/g,
  /\bcrema de (calabaza|verduras|calabacin|puerros?|cacahuete)\b/g,
  /\bharina de (maiz|arroz|garbanzos?|almendras?|yuca|mandioca)( precocida)?\b|\bmaicena\b|\bfecula\b|\bmasa harina\b|\bharina p\.?a\.?n\.?/g,
  /\b((pre-?cooked |white |yellow )*(corn|maize|rice|chickpea|almond|cassava) (flour|meal)|cornmeal|cornflour|cornstarch)\b/g,
  /\b[a-z ]*sin gluten\b|\bgluten[- ]free [a-z]+/g,
  /\bpasta de (tomate|pimiento|ajo|curry|aji|achiote)\b/g,
  /\bmanteca de (cerdo|cacao|karite)\b/g,
  /\bmantequilla de cacahuete\b/g,
  /\b(verdes?|partes?) claras?\b/g,
  /\bcrema (catalana|pastelera de calabaza)\b/g,
];

export function sinAcentos(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const PATRONES: [string, RegExp][] = Object.entries(CLAVES).map(([id, palabras]) => [
  id,
  new RegExp(`(^|[^a-z])(${palabras.map((p) => p.replace(/ /g, "\\s+")).join("|")})(es|s)?($|[^a-z])`),
]);

/** Alérgenos de un texto de ingrediente. */
export function alergenosDe(texto: string): string[] {
  let t = sinAcentos(texto);
  // «leche de almendra» no es lácteo pero sí fruto de cáscara: se conserva la palabra «almendra».
  t = t.replace(/\bleche de (almendras?|soja)\b/g, " $1 ").replace(/\bmantequilla de cacahuete\b/g, " cacahuete ");
  for (const re of EXCEPCIONES) t = t.replace(re, " ");
  return PATRONES.filter(([, re]) => re.test(t)).map(([id]) => id);
}

/** Alérgenos de toda la receta, en el orden del Anexo II. */
export function alergenosReceta(r: Receta): string[] {
  const s = new Set<string>();
  for (const i of r.ingredientes) for (const a of alergenosDe(i.nombre)) s.add(a);
  return ALERGENOS.map((a) => a.id).filter((id) => s.has(id));
}

export function nombreAlergeno(id: string, idioma: "es" | "en" = "es"): string {
  const a = ALERGENOS.find((x) => x.id === id);
  return a ? a[idioma] : id;
}
