/** Conversión de medidas caseras e imperiales a g, ml y °C. La usan el linter y `arregla`. */
import { redondear } from "./escala.js";
import type { Idioma } from "./tipos.js";
import { MEDIDAS_CASERAS, type Medida } from "./vocabulario.js";

/** °F → °C redondeado a 5, como se pone un horno: 350 °F → 175 °C. */
export function aCelsius(fahrenheit: number): number {
  return Math.round(((fahrenheit - 32) * 5) / 9 / 5) * 5;
}

export interface Equivalencia {
  cantidad: number;
  unidad: "g" | "ml";
  medida: Medida;
}

/** «2 cucharadas» → 30 ml. Undefined si la medida no tiene equivalencia fija (un vaso, una lata). */
export function equivalencia(cantidad: number, unidadTexto: string): Equivalencia | undefined {
  const medida = MEDIDAS_CASERAS[unidadTexto.trim().toLowerCase().replace(/\.$/, "")];
  if (!medida?.a || !medida.factor || !(cantidad > 0)) return undefined;
  return { cantidad: redondear(cantidad * medida.factor, medida.a), unidad: medida.a, medida };
}

const NUMERO = String.raw`(\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?|½|¼|¾|⅓|⅔)`;
const FRACCION: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
function numero(t: string): number {
  if (FRACCION[t]) return FRACCION[t];
  const f = /^(\d+)\s*\/\s*(\d+)$/.exec(t);
  return f ? Number(f[1]) / Number(f[2]) : Number(t.replace(",", "."));
}

interface Imperial {
  re: RegExp;
  /** Devuelve el arreglo en cada idioma a partir del número (si lo hay). */
  arreglo: (n: number | undefined) => { es: string; en: string };
}

const IMPERIALES: Imperial[] = [
  {
    re: new RegExp(String.raw`(?<![\d.,])(\d{2,3})\s*(?:°|º)\s*F\b|(?<![\d.,])(\d{2,3})\s*(?:degrees?\s+)?(?:fahrenheit|F\b)`, "gi"),
    arreglo: (n) => {
      const c = aCelsius(n!);
      return { es: `son ${c} °C: escribe «${c} °C»`, en: `that's ${c} °C: write «${c} °C»` };
    },
  },
  { re: /°\s?F\b|\bfahrenheit\b/gi, arreglo: () => ({ es: "usa °C: °C = (°F − 32) × 5/9", en: "use °C: °C = (°F − 32) × 5/9" }) },
  {
    re: new RegExp(String.raw`(?:${NUMERO}\s*)?\b(?:fl\.?\s*oz|fluid\s+ounces?)\b`, "gi"),
    arreglo: (n) => (n ? { es: `≈ ${redondear(n * 29.57, "ml")} ml`, en: `≈ ${redondear(n * 29.57, "ml")} ml` } : { es: "1 fl oz ≈ 30 ml", en: "1 fl oz ≈ 30 ml" }),
  },
  {
    re: new RegExp(String.raw`(?:${NUMERO}\s*)?\b(?:oz|ounces?)\b`, "gi"),
    arreglo: (n) => (n ? { es: `≈ ${redondear(n * 28.35, "g")} g`, en: `≈ ${redondear(n * 28.35, "g")} g` } : { es: "1 oz ≈ 28 g", en: "1 oz ≈ 28 g" }),
  },
  {
    re: new RegExp(String.raw`(?:${NUMERO}\s*)?\b(?:lbs?|pounds?)\b`, "gi"),
    arreglo: (n) => (n ? { es: `≈ ${redondear(n * 453.6, "g")} g`, en: `≈ ${redondear(n * 453.6, "g")} g` } : { es: "1 lb ≈ 454 g", en: "1 lb ≈ 454 g" }),
  },
  {
    re: new RegExp(String.raw`(?:${NUMERO}\s*-?\s*)?\b(?:inch(?:es)?)\b`, "gi"),
    arreglo: (n) => (n ? { es: `≈ ${Math.round(n * 2.54)} cm`, en: `≈ ${Math.round(n * 2.54)} cm` } : { es: "1 pulgada = 2,54 cm", en: "1 inch = 2.54 cm" }),
  },
  {
    re: new RegExp(String.raw`(?:${NUMERO}\s*)?\b(?:cups?)\b`, "gi"),
    arreglo: (n) =>
      n
        ? { es: `≈ ${redondear(n * 240, "ml")} ml, y si es sólido, pésalo`, en: `≈ ${redondear(n * 240, "ml")} ml, and weigh it if it's solid` }
        : { es: "las tazas van de 240 a 250 ml: mide en ml o pesa en g", en: "cups run 240-250 ml: use ml or g" },
  },
  { re: /\b(?:sticks?\s+of\s+butter)\b/gi, arreglo: () => ({ es: "1 barra de mantequilla (EE. UU.) = 113 g", en: "1 stick of butter = 113 g" }) },
  { re: /\b(?:pints?|quarts?|gallons?)\b/gi, arreglo: () => ({ es: "la pinta cambia según el país: escribe los ml", en: "pints differ by country: write the ml" }) },
];

/** «180 °C (350 °F)», «23 cm / 9 inch»: la medida imperial solo acompaña a la métrica, y no estorba. */
export function esEquivalenciaAparte(texto: string, indice: number): boolean {
  return /\d\s*(?:°\s*C|º\s*C|cm|mm|g|kg|ml|l)\b[^\d(/]{0,3}[(/]\s*(?:about\s+|aprox\.?\s+|unos\s+|≈\s*|~\s*)?$/i.test(texto.slice(Math.max(0, indice - 30), indice));
}

/** Unidades imperiales de un texto, cada una con su equivalencia. Cada trozo del texto se cuenta una vez. */
export function imperialesEn(texto: string, idioma: Idioma): { texto: string; arreglo: string }[] {
  const out: { texto: string; arreglo: string }[] = [];
  const usados: [number, number][] = [];
  for (const { re, arreglo } of IMPERIALES) {
    for (const m of texto.matchAll(re)) {
      const ini = m.index!;
      const fin = ini + m[0].length;
      if (usados.some(([a, b]) => ini < b && fin > a)) continue;
      usados.push([ini, fin]);
      if (esEquivalenciaAparte(texto, ini)) continue;
      const n = m.slice(1).find((x) => x !== undefined);
      const fix = arreglo(n === undefined ? undefined : numero(n))[idioma];
      out.push({ texto: m[0].trim(), arreglo: idioma === "es" ? fix.replace(/(\d)\.(\d)/g, "$1,$2") : fix });
    }
  }
  return out;
}
