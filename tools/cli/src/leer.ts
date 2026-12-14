import { parse as parseYaml } from "yaml";
import type { Idioma, Ingrediente, Meta, Paso, Problema, Receta, Unidad } from "./tipos.js";

/** Alias de las claves del front matter (español e inglés → nombre interno). */
const CLAVES: Record<string, string> = {
  titulo: "titulo", título: "titulo", title: "titulo",
  raciones: "raciones", servings: "raciones",
  tiempo: "tiempo", time: "tiempo",
  dificultad: "dificultad", difficulty: "dificultad",
  categoria: "categoria", categoría: "categoria", category: "categoria",
  region: "region", región: "region",
  pais: "pais", país: "pais", country: "pais",
  etiquetas: "etiquetas", tags: "etiquetas",
  autor: "autor", autora: "autor", author: "autor",
  cocinada_por: "cocinada_por", cooked_by: "cocinada_por",
  inspiracion: "inspiracion", inspiración: "inspiracion", inspired_by: "inspiracion",
  referencias: "referencias", references: "referencias", contrastada_con: "referencias",
  idioma: "idioma", lang: "idioma", language: "idioma",
};

const CLAVES_TIEMPO: Record<string, keyof Meta["tiempo"]> = {
  preparacion: "preparacion", preparación: "preparacion", prep: "preparacion",
  coccion: "coccion", cocción: "coccion", cook: "coccion",
  reposo: "reposo", rest: "reposo",
};

/** Claves del front matter que se reconocen, en cualquiera de sus formas. */
export const CLAVES_CONOCIDAS = new Set(Object.keys(CLAVES));

/** Claves y encabezados que solo existen en un idioma: sirven para saber en cuál está la receta. */
const SOLO_EN = new Set([
  "title", "servings", "time", "difficulty", "category", "country", "tags", "author", "cooked_by", "inspired_by", "references",
  "prep", "cook", "rest", "ingredients", "equipment", "tools", "steps", "method", "instructions", "notes", "tips",
]);
const SOLO_ES = new Set([
  "titulo", "título", "raciones", "tiempo", "dificultad", "categoria", "categoría", "pais", "país", "etiquetas", "autor", "autora",
  "cocinada_por", "inspiracion", "inspiración", "referencias", "contrastada_con", "preparacion", "preparación", "coccion", "cocción",
  "reposo", "ingredientes", "utensilios", "pasos", "elaboracion", "elaboración", "notas", "consejos",
]);

/** Secciones de nivel 2 reconocidas. */
const SECCIONES: Record<string, "ingredientes" | "utensilios" | "pasos" | "notas"> = {
  ingredientes: "ingredientes", ingredients: "ingredientes",
  utensilios: "utensilios", equipment: "utensilios", tools: "utensilios",
  pasos: "pasos", preparacion: "pasos", preparación: "pasos", elaboracion: "pasos", elaboración: "pasos",
  steps: "pasos", method: "pasos", instructions: "pasos",
  notas: "notas", notes: "notas", consejos: "notas", tips: "notas",
};

/** Unidades escritas → unidad canónica. Lo que no esté aquí no es una unidad admitida. */
export const UNIDADES: Record<string, Unidad> = {
  g: "g", gr: "g", grs: "g", gramo: "g", gramos: "g", gram: "g", grams: "g",
  kg: "kg", kilo: "kg", kilos: "kg", kilogramo: "kg", kilogramos: "kg",
  ml: "ml", mililitro: "ml", mililitros: "ml", milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml",
  l: "l", litro: "l", litros: "l", liter: "l", liters: "l", litre: "l", litres: "l",
  ud: "ud", uds: "ud", u: "ud", unidad: "ud", unidades: "ud", pieza: "ud", piezas: "ud",
  unit: "ud", units: "ud", pc: "ud", pcs: "ud", piece: "ud", pieces: "ud",
};

const FRACCIONES: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** Convierte «1,5», «1.5», «1/2», «1 1/2», «½» en número. Devuelve NaN si no es un número. */
export function leerNumero(texto: string): number {
  let t = texto.trim();
  for (const [f, v] of Object.entries(FRACCIONES)) {
    if (t.includes(f)) {
      const resto = t.replace(f, "").trim();
      const base = resto === "" ? 0 : leerNumero(resto);
      return Number.isNaN(base) ? NaN : base + v;
    }
  }
  const mixta = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (mixta) return Number(mixta[1]) + Number(mixta[2]) / Number(mixta[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(t);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  // «1.500» es ambiguo (miles en España, decimal en inglés): no se adivina, el linter pide escribirlo sin punto.
  if (PUNTO_DE_MILES.test(t)) return NaN;
  t = t.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
  return Number(t);
}

export const PUNTO_DE_MILES = /^\d{1,3}(\.\d{3})+$/;

const RE_TIEMPO =
  /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|a|to)\s*(\d+(?:[.,]\d+)?))?\s*(h|horas?|hours?|hrs?|min(?:utos?|utes?|s)?|mins?|s|seg(?:undos?)?|segs?|sec(?:onds?)?|secs?)\b/gi;
/** «180 °C», «180°», «180 ºC», «5 °C», «180 grados». No «350 °F». */
const RE_TEMPERATURA = /(?<![\d,.])(-?\d{1,3})\s*(?:°|º)\s*(?:C\b|(?![\s]*F\b))|(?<![\d,.])(\d{2,3})\s*grados\b(?!\s*f)/gi;

/**
 * Lo que va delante de una duración y la convierte en otra cosa:
 * un momento («a los 8 min»), una parte («los primeros 25 min»), una frecuencia («cada 5 min»)
 * o una alternativa («3 o 4 h», «mínimo 2 h»).
 */
const NO_ES_DURACION =
  /\b(a\s+los|al\s+cabo\s+de|tras|pasados|(?:en\s+|durante\s+)?los\s+(?:primeros|[uú]ltimos)|cada|m[ií]nimo|como\s+m[ií]nimo|every|after|the\s+(?:first|last)|\d+(?:[.,]\d+)?\s+(?:o|or))\s*$/i;

/** Expresiones de tiempo con palabras → minutos con cifra, para poder sumarlas. */
const TIEMPO_EN_PALABRAS: [RegExp, string][] = [
  [/\b(\d+)\s*(?:h|horas?)\s+y\s+media\b/gi, "$1 h 30 min"],
  [/\b(\d+)\s+and\s+a\s+half\s+hours?\b/gi, "$1 h 30 min"],
  [/\b(una\s+)?hora\s+y\s+media\b/gi, "90 min"],
  [/\bmedia\s+hora\b/gi, "30 min"],
  [/\bun\s+cuarto\s+de\s+hora\b/gi, "15 min"],
  [/\btres\s+cuartos\s+de\s+hora\b/gi, "45 min"],
  [/\buna\s+hora\b/gi, "60 min"],
  [/\bun\s+minuto\b/gi, "1 min"],
  [/\b(an\s+)?hour\s+and\s+a\s+half\b/gi, "90 min"],
  [/\bthree\s+quarters\s+of\s+an\s+hour\b/gi, "45 min"],
  [/\ba\s+quarter\s+of\s+an\s+hour\b/gi, "15 min"],
  [/\bhalf\s+an\s+hour\b/gi, "30 min"],
  [/\ban\s+hour\b/gi, "60 min"],
  [/\ba\s+minute\b/gi, "1 min"],
  [/\b(\d+)\s*h\s*(\d{1,2})\b(?!\s*(?:min|°))/gi, "$1 h $2 min"],
];

/**
 * Duraciones de un texto, una a una, en minutos. Con rangos («8-10 min») toma el máximo.
 * `menciona` es true si el texto habla de tiempo aunque no sea una duración («a los 8 min»).
 */
export function duracionesEn(textoOriginal: string): { duraciones: number[]; menciona: boolean } {
  let texto = textoOriginal;
  for (const [re, por] of TIEMPO_EN_PALABRAS) texto = texto.replace(re, por);
  const duraciones: number[] = [];
  let menciona = false;
  for (const m of texto.matchAll(RE_TIEMPO)) {
    menciona = true;
    if (NO_ES_DURACION.test(texto.slice(0, m.index))) continue;
    const valor = Number((m[2] ?? m[1]).replace(",", "."));
    const u = m[3].toLowerCase();
    const min = u.startsWith("h") ? valor * 60 : u.startsWith("s") ? valor / 60 : valor;
    duraciones.push(Math.round(min * 100) / 100);
  }
  return { duraciones, menciona };
}

/**
 * Todas las cifras de tiempo de un texto, en minutos y ordenadas, sean duraciones o momentos
 * («a los 8 min», «cada 5 min»). Un rango sale como «8-10». Sirve para comparar una receta con su traducción.
 */
export function tiemposMencionados(textoOriginal: string): string[] {
  let texto = textoOriginal;
  for (const [re, por] of TIEMPO_EN_PALABRAS) texto = texto.replace(re, por);
  const out: string[] = [];
  for (const m of texto.matchAll(RE_TIEMPO)) {
    const u = m[3].toLowerCase();
    const factor = u.startsWith("h") ? 60 : u.startsWith("s") ? 1 / 60 : 1;
    const min = (x: string) => String(Math.round(Number(x.replace(",", ".")) * factor * 100) / 100);
    out.push(m[2] ? `${min(m[1])}-${min(m[2])}` : min(m[1]));
  }
  return out.sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b));
}

/** Suma de las duraciones de un texto (0 si solo menciona momentos; undefined si no habla de tiempo). */
export function minutosEn(texto: string): number | undefined {
  const { duraciones, menciona } = duracionesEn(texto);
  if (!menciona) return undefined;
  return Math.round(duraciones.reduce((a, b) => a + b, 0) * 100) / 100;
}

export function temperaturasEn(texto: string): number[] {
  return [...new Set([...texto.matchAll(RE_TEMPERATURA)].map((m) => Number(m[1] ?? m[2])))];
}

/** Traduce los errores de YAML más comunes a algo que entienda quien no programa. */
export function explicarYaml(mensaje: string, idioma: Idioma = "es"): string {
  const en = idioma === "en";
  const primera = mensaje.split("\n")[0];
  const linea = /line (\d+)/.exec(mensaje)?.[1];
  const donde = linea ? (en ? ` (line ${Number(linea) + 1})` : ` (línea ${Number(linea) + 1})`) : "";
  let pista = en ? "Each line should be «key: value»." : "Cada línea tiene que ser «clave: valor».";
  if (/Nested mappings|mapping values are not allowed|Implicit map keys/i.test(mensaje))
    pista = en ? "A value with a colon needs quotes: title: \"Stew: the long version\"." : "Un valor con dos puntos va entre comillas: titulo: \"Caldo: el de mi abuela\".";
  else if (/tab/i.test(mensaje)) pista = en ? "There's a tab: indent with spaces." : "Hay un tabulador: sangra con espacios.";
  else if (/flow (sequence|collection)|Missing closing|Unexpected end/i.test(mensaje))
    pista = en ? "A bracket is left open: tags: [vegetarian, snack]." : "Falta cerrar un corchete: etiquetas: [vegetariana, tapa].";
  else if (/Unexpected scalar|Nested/i.test(mensaje))
    pista = en ? "Missing space after the colon: «servings: 4»." : "Falta el espacio detrás de los dos puntos: «raciones: 4».";
  return en
    ? `Can't read the front matter between the --- lines${donde}. ${pista} [${primera}]`
    : `No se puede leer el bloque de datos entre las líneas ---${donde}. ${pista} [${primera}]`;
}

/**
 * Idioma de la receta. Manda la clave `idioma`/`lang` si está; si no, las claves del front matter y los
 * encabezados (title/servings/## Ingredients frente a titulo/raciones/## Ingredientes). La carpeta /en/
 * solo desempata, para que el linter sirva en recetarios con otra estructura.
 */
export function detectarIdioma(crudo: Record<string, unknown>, cuerpo: string, ruta: string): Idioma {
  const declarado = Object.entries(crudo).find(([k]) => CLAVES[normalizarClave(k)] === "idioma")?.[1];
  if (typeof declarado === "string" && /^(es|en)\b/i.test(declarado.trim())) return declarado.trim().slice(0, 2).toLowerCase() as Idioma;
  const palabras = [...Object.keys(crudo)];
  const tiempo = Object.entries(crudo).find(([k]) => CLAVES[normalizarClave(k)] === "tiempo")?.[1];
  if (tiempo && typeof tiempo === "object") palabras.push(...Object.keys(tiempo));
  for (const m of cuerpo.matchAll(/^##\s+(.+?)\s*#*\s*$/gm)) palabras.push(m[1].replace(/\(.*?\)/g, "").replace(/[:.]/g, " ").trim().split(/\s+/)[0]);
  let puntos = 0;
  for (const p of palabras.map(normalizarClave)) puntos += SOLO_EN.has(p) ? 1 : SOLO_ES.has(p) ? -1 : 0;
  if (puntos) return puntos > 0 ? "en" : "es";
  return /\/en\//.test("/" + ruta.replace(/\\/g, "/")) ? "en" : "es";
}

function normalizarClave(k: string): string {
  return k.trim().toLowerCase();
}

function separarFrontMatter(texto: string): { yaml: string; cuerpo: string; lineaCuerpo: number } | null {
  const t = texto.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!t.startsWith("---\n")) return null;
  const fin = t.indexOf("\n---", 4);
  if (fin === -1) return null;
  const yaml = t.slice(4, fin);
  const despues = t.indexOf("\n", fin + 4);
  const cuerpo = despues === -1 ? "" : t.slice(despues + 1);
  const lineaCuerpo = yaml.split("\n").length + 3;
  return { yaml, cuerpo, lineaCuerpo };
}

function numeroODefecto(v: unknown, def: number): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = leerNumero(v);
    return Number.isNaN(n) ? def : n;
  }
  return def;
}

function lista(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string" && v.trim()) return v.split(",").map((x) => x.trim()).filter(Boolean);
  return [];
}

function celdas(linea: string): string[] {
  let l = linea.trim();
  if (l.startsWith("|")) l = l.slice(1);
  if (l.endsWith("|")) l = l.slice(0, -1);
  return l.split("|").map((c) => c.trim());
}

function esSeparador(linea: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(linea.trim());
}

/** Lee una receta desde el texto del archivo. Nunca lanza: anota problemas. */
export function leerReceta(texto: string, ruta: string): Receta {
  const problemas: Problema[] = [];
  const rutaNorm = ruta.replace(/\\/g, "/");
  const slug = rutaNorm.split("/").pop()!.replace(/\.md$/i, "");

  const partes = separarFrontMatter(texto);
  let crudo: Record<string, unknown> = {};
  let cuerpo = texto.replace(/\r\n?/g, "\n");
  let lineaCuerpo = 1;
  let errorYaml: string | undefined;
  if (partes) {
    cuerpo = partes.cuerpo;
    lineaCuerpo = partes.lineaCuerpo;
    try {
      const v = parseYaml(partes.yaml);
      if (v && typeof v === "object" && !Array.isArray(v)) crudo = v as Record<string, unknown>;
    } catch (e) {
      errorYaml = (e as Error).message;
    }
  }
  const idioma = detectarIdioma(crudo, cuerpo, rutaNorm);
  const t = (es: string, en: string) => (idioma === "en" ? en : es);
  if (!partes) {
    problemas.push({
      regla: "front-matter",
      gravedad: "error",
      linea: 1,
      mensaje: t(
        "Falta el bloque de datos del principio, entre dos líneas ---. Cópialo de la plantilla («quecocino nueva»).",
        "Missing the front matter block between two --- lines. Copy it from the template («quecocino new --en»).",
      ),
    });
  } else if (errorYaml) {
    problemas.push({ regla: "front-matter", gravedad: "error", linea: 2, mensaje: explicarYaml(errorYaml, idioma) });
  }

  const d: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(crudo)) {
    const interna = CLAVES[normalizarClave(k)];
    if (interna) d[interna] = v;
  }
  const tiempoCrudo = (d.tiempo && typeof d.tiempo === "object" ? d.tiempo : {}) as Record<string, unknown>;
  const tiempo = { preparacion: 0, coccion: 0, reposo: 0 };
  for (const [k, v] of Object.entries(tiempoCrudo)) {
    const interna = CLAVES_TIEMPO[normalizarClave(k)];
    if (interna) tiempo[interna] = numeroODefecto(v, 0);
  }

  const meta: Meta = {
    titulo: typeof d.titulo === "string" ? d.titulo.trim() : "",
    raciones: numeroODefecto(d.raciones, NaN),
    tiempo,
    dificultad: numeroODefecto(d.dificultad, NaN),
    categoria: typeof d.categoria === "string" ? d.categoria.trim() : "",
    region: typeof d.region === "string" ? d.region.trim() : undefined,
    pais: typeof d.pais === "string" ? d.pais.trim() : undefined,
    etiquetas: lista(d.etiquetas).map((e) => e.toLowerCase()),
    autor: typeof d.autor === "string" ? d.autor.trim().replace(/^@/, "") : "",
    cocinadaPor: lista(d.cocinada_por).map((u) => u.replace(/^@/, "")),
    inspiracion: typeof d.inspiracion === "string" ? d.inspiracion.trim() : undefined,
    referencias: lista(d.referencias),
  };

  // Cuerpo: secciones de nivel 2.
  const lineas = cuerpo.split("\n");
  type Seccion = "descripcion" | "ingredientes" | "utensilios" | "pasos" | "notas" | "otra";
  let seccion = "descripcion" as Seccion;
  let grupo: string | undefined;
  const descripcion: string[] = [];
  const notas: string[] = [];
  const utensilios: string[] = [];
  const ingredientes: Ingrediente[] = [];
  const pasos: Paso[] = [];
  const vistas = new Set<string>();
  let cabeceraTabla: string[] | null = null;

  for (let i = 0; i < lineas.length; i++) {
    const linea = lineas[i];
    const n = lineaCuerpo + i;
    const h2 = /^##\s+(.+?)\s*#*\s*$/.exec(linea);
    if (h2 && !linea.startsWith("###")) {
      // «## Ingredientes (para 4)», «## Pasos:», «## Ingredientes para la masa» → la sección conocida.
      const nombre = h2[1]
        .toLowerCase()
        .normalize("NFC")
        .replace(/\(.*?\)/g, "")
        .replace(/[:.\s]+$/, "")
        .trim();
      const primera = nombre.split(/\s+/)[0];
      seccion = (SECCIONES[nombre] ?? SECCIONES[primera] ?? "otra") as Seccion;
      if (seccion !== "otra") {
        if (vistas.has(seccion)) {
          problemas.push({ regla: "estructura", gravedad: "error", linea: n, mensaje: t(`La sección «${h2[1]}» sale dos veces.`, `Section «${h2[1]}» appears twice.`) });
        }
        vistas.add(seccion);
      }
      grupo = undefined;
      cabeceraTabla = null;
      continue;
    }
    if (/^#\s/.test(linea)) continue; // un H1 opcional se ignora: el título va en el front matter
    switch (seccion) {
      case "descripcion":
        descripcion.push(linea);
        break;
      case "notas":
        notas.push(linea);
        break;
      case "utensilios": {
        const m = /^\s*[-*]\s+(.+)$/.exec(linea);
        if (m) utensilios.push(m[1].trim());
        break;
      }
      case "ingredientes": {
        const h3 = /^###\s+(.+?)\s*$/.exec(linea);
        if (h3) {
          grupo = h3[1];
          cabeceraTabla = null;
          break;
        }
        if (!linea.trim().startsWith("|")) {
          if (/^\s*[-*]\s+/.test(linea)) {
            problemas.push({
              regla: "tabla-ingredientes",
              gravedad: "error",
              linea: n,
              mensaje: t(
                "Los ingredientes van en la tabla «| Cantidad | Unidad | Ingrediente |», no en una lista.",
                "Ingredients go in the «| Quantity | Unit | Ingredient |» table, not in a list.",
              ),
            });
          }
          break;
        }
        if (esSeparador(linea)) break;
        const c = celdas(linea);
        if (!cabeceraTabla) {
          cabeceraTabla = c.map((x) => x.toLowerCase());
          continue;
        }
        if (c.length < 3) {
          problemas.push({
            regla: "tabla-ingredientes",
            gravedad: "error",
            linea: n,
            mensaje: t("Cada fila lleva tres columnas: cantidad, unidad e ingrediente.", "Each row needs three columns: quantity, unit and ingredient."),
          });
          break;
        }
        const [cantTexto, unidadTexto, ...resto] = c;
        const nombre = resto.join(" | ").trim();
        let ct = cantTexto.trim();
        const fijo = ct.startsWith("=");
        if (fijo) ct = ct.slice(1).trim();
        const cantidad = leerNumero(ct);
        const unidad = UNIDADES[unidadTexto.trim().toLowerCase().replace(/\.$/, "")];
        ingredientes.push({
          cantidad,
          unidad: unidad ?? (unidadTexto.trim() as Unidad),
          nombre,
          cantidadTexto: cantTexto.trim(),
          fijo,
          grupo,
          linea: n,
        });
        break;
      }
      case "pasos": {
        const m = /^\s*(\d+)[.)]\s+(.+)$/.exec(linea);
        if (m) {
          pasos.push({ texto: m[2].trim(), linea: n, temperaturas: [] });
        } else if (/^\s*[-*]\s+/.test(linea)) {
          problemas.push({
            regla: "pasos-numerados",
            gravedad: "error",
            linea: n,
            mensaje: t("Los pasos van numerados (1. 2. 3.), no con guiones.", "Steps are numbered (1. 2. 3.), not bulleted."),
          });
        } else if (linea.trim() && pasos.length) {
          // Como en Markdown: una línea suelta debajo de un paso es parte de ese paso (y pasa por el linter).
          pasos[pasos.length - 1].texto += " " + linea.trim();
        } else if (linea.trim()) {
          problemas.push({
            regla: "pasos-numerados",
            gravedad: "error",
            linea: n,
            mensaje: t(
              "Texto fuera de un paso numerado: empieza con «1.» o llévalo a «## Notas».",
              "Text outside a numbered step: start it with «1.» or move it to «## Notes».",
            ),
          });
        }
        break;
      }
      default:
        break;
    }
  }
  for (const p of pasos) {
    p.minutos = minutosEn(p.texto);
    p.duraciones = duracionesEn(p.texto).duraciones;
    p.temperaturas = temperaturasEn(p.texto);
  }

  return {
    ruta: rutaNorm,
    slug,
    idioma,
    meta,
    crudo,
    descripcion: descripcion.join("\n").trim(),
    ingredientes,
    utensilios,
    pasos,
    notas: notas.join("\n").trim(),
    problemas,
  };
}
