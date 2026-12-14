/**
 * Etiquetas de dieta (vegetariana, vegana) contra los ingredientes.
 * Se compara el nombre sin tildes, como palabra completa y quitando antes las versiones vegetales
 * («leche de almendra», «mantequilla vegetal», «caldo de verduras»).
 */
import { sinAcentos } from "./alergenos.js";
import { nombreBase } from "./compra.js";
import type { Receta } from "./tipos.js";

export type Dieta = "vegetariana" | "vegana";

const ETIQUETAS: Record<string, Dieta> = {
  vegetariana: "vegetariana", vegetariano: "vegetariana", vegetarian: "vegetariana", veggie: "vegetariana",
  vegana: "vegana", vegano: "vegana", vegan: "vegana", "plant-based": "vegana",
};

/** Carne, pescado y marisco, y lo que sale de ellos. Ninguna de las dos dietas lo admite. */
const ANIMAL = [
  "jamon", "chorizo", "chistorra", "salchichon", "salchicha", "sobrasada", "butifarra", "morcilla", "panceta", "pancetta", "beicon", "bacon",
  "tocino", "lardo", "guanciale", "lacon", "cecina", "lomo", "costilla", "chuleta", "solomillo", "carrillada", "rabo", "oreja", "manitas",
  "pollo", "gallina", "pavo", "pato", "codorniz", "conejo", "carne", "ternera", "vacuno", "res", "buey", "cerdo", "cordero", "cabrito",
  "higado", "tuetano", "chicharron", "atun", "bonito", "anchoa", "boqueron", "sardina", "caballa", "bacalao", "merluza",
  "salmon", "lubina", "rape", "pescado", "marisco", "gamba", "langostino", "camaron", "cigala", "cangrejo", "pulpo", "calamar",
  "chipiron", "sepia", "mejillon", "almeja", "berberecho", "vieira", "ostra", "surimi", "fumet", "gelatina", "colapez",
  "manteca de cerdo", "caldo de carne", "caldo de pollo", "caldo de pescado", "caldo de ave", "caldo de huesos",
  "salsa worcestershire", "salsa perrins", "salsa inglesa", "salsa de pescado",
  "ham", "bacon", "lard", "sausage", "chicken", "beef", "pork", "lamb", "veal", "meat", "turkey", "duck", "mince", "tuna", "anchovy",
  "anchovies", "sardine", "cod", "salmon", "fish", "seafood", "shrimp", "prawn", "crab", "lobster", "octopus", "squid", "mussel", "clam",
  "gelatin", "gelatine", "chicken stock", "beef stock", "fish stock", "chicken broth", "beef broth", "worcestershire", "fish sauce",
];

/** Lo que una receta vegetariana admite y una vegana no. */
const DE_ANIMAL = [
  "huevo", "yema", "claras", "leche", "nata", "crema de leche", "crema agria", "crema mexicana", "crema fresca", "mantequilla", "manteca",
  "ghee", "queso", "parmesano", "mozzarella", "feta", "requeson", "ricota", "mascarpone", "yogur", "kefir", "suero de leche", "cuajada",
  "miel", "mayonesa", "merengue", "dulce de leche", "leche condensada", "leche evaporada",
  "egg", "yolk", "milk", "cream", "butter", "cheese", "parmesan", "yogurt", "yoghurt", "honey", "buttermilk", "whey", "mayonnaise",
];

/** Versiones vegetales o nombres que engañan: se quitan antes de buscar. */
const VEGETALES = [
  /\b(leche|bebida|nata|crema|yogur|queso|mantequilla|manteca|cuajada)\s+(de\s+)?(almendras?|coco|avena|soja|arroz|anacardos?|avellanas?|cacahuete|cacao|karite|vegetal|vegana?)\b/g,
  /\b(leche|bebida|nata|mantequilla|queso|yogur)\s+vegetal\b/g,
  /\b(caldo|fondo)\s+(de\s+)?(verduras|vegetal|hortalizas|setas)\b/g,
  /\b(carne|chorizo|jamon|hamburguesa|salchicha)s?\s+(vegetal|vegana?|de\s+soja)\b/g,
  /\bcarne\s+de\s+(membrillo|coco)\b/g,
  /\bsoja\s+texturizada\b/g,
  /\bmiel\s+de\s+(cana|palma|agave)\b/g,
  /\bgelatina\s+vegetal\b/g,
  /\btocino\s+de\s+cielo\b/g,
  /\b(coconut|oat|almond|soy|soya|rice|cashew|plant|plant-based|vegan)\s+(milk|cream|butter|cheese|yogh?urt)\b/g,
  /\b(peanut|cocoa|nut|almond|cashew|apple)\s+butter\b/g,
  /\b(vegetable|veggie|mushroom)\s+(stock|broth)\b/g,
  /\bbutter\s+beans?\b|\bcream\s+of\s+tartar\b|\beggplants?\b/g,
];
/** El tocino de cielo lleva yema: vegetariano sí, vegano no. */
const SOLO_VEGANA = [/\btocino\s+de\s+cielo\b/g];

const patron = (palabras: string[]) => new RegExp(`(^|[^a-z])(${palabras.map((p) => p.replace(/ /g, "\\s+")).join("|")})(es|s)?($|[^a-z])`);
const RE_ANIMAL = patron(ANIMAL);
const RE_DE_ANIMAL = patron(DE_ANIMAL);

/** Dietas que declara la receta por sus etiquetas. */
export function dietasDe(etiquetas: string[]): Dieta[] {
  return [...new Set(etiquetas.map((e) => ETIQUETAS[sinAcentos(e)]).filter(Boolean))];
}

/** La palabra que choca con la dieta, o undefined si el ingrediente vale. */
export function choqueConDieta(ingrediente: string, dieta: Dieta): string | undefined {
  let t = sinAcentos(nombreBase(ingrediente));
  const animal = (texto: string) => RE_ANIMAL.exec(texto)?.[2];
  if (dieta === "vegana") {
    let v = t;
    for (const re of SOLO_VEGANA) v = v.replace(re, " huevo ");
    for (const re of VEGETALES) v = v.replace(re, " ");
    // «crema» sola es nata (México); «crema de calabaza», no.
    return animal(v) ?? RE_DE_ANIMAL.exec(v)?.[2] ?? (/^\s*cremas?\s*$/.test(v) ? "crema" : undefined);
  }
  for (const re of VEGETALES) t = t.replace(re, " ");
  return animal(t);
}

/** ¿Se marca como opcional, en su fila, en su grupo o en una frase de las notas que lo nombra? */
export function esOpcional(r: Receta, nombre: string, grupo?: string): boolean {
  const opcional = /\b(opcional(es)?|optional)\b/;
  if (opcional.test(sinAcentos(nombre)) || (grupo && opcional.test(sinAcentos(grupo)))) return true;
  const base = sinAcentos(nombreBase(nombre));
  const clave = base.split(/\s+/).find((w) => w.length > 3) ?? base;
  return sinAcentos(r.notas)
    .split(/[.\n;]/)
    .some((frase) => opcional.test(frase) && frase.includes(clave.replace(/(es|s)$/, "")));
}
