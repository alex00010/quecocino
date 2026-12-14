import type { Idioma, Ingrediente, Receta, Unidad } from "./tipos.js";

/** Redondeo «de cocina»: nadie pesa 237,4 g de harina. */
export function redondear(valor: number, unidad: Unidad): number {
  if (unidad === "ud") {
    // Media unidad tiene sentido (½ cebolla); por debajo de 1 se queda en ½ o ¼.
    if (valor < 1) return Math.max(0.25, Math.round(valor * 4) / 4);
    return Math.round(valor * 2) / 2;
  }
  if (unidad === "kg" || unidad === "l") return Math.round(valor * 100) / 100;
  if (valor >= 200) return Math.round(valor / 5) * 5;
  if (valor >= 20) return Math.round(valor);
  if (valor >= 2) return Math.round(valor * 2) / 2;
  // Por debajo de 0,1 g (azafrán, levadura para una ración) se dan dos decimales en vez de «0 g».
  return valor >= 0.1 ? Math.round(valor * 10) / 10 : Math.max(0.01, Math.round(valor * 100) / 100);
}

/** Pasa a la unidad base (g o ml) para sumar o escalar sin perder precisión. */
export function aBase(cantidad: number, unidad: Unidad): { cantidad: number; unidad: Unidad } {
  if (unidad === "kg") return { cantidad: cantidad * 1000, unidad: "g" };
  if (unidad === "l") return { cantidad: cantidad * 1000, unidad: "ml" };
  return { cantidad, unidad };
}

/** De g/ml a kg/l cuando la cifra es grande y redonda (1500 g → 1,5 kg; 1125 g se queda en g). */
export function legible(cantidad: number, unidad: Unidad): { cantidad: number; unidad: Unidad } {
  const redonda = cantidad >= 1000 && Math.abs(cantidad / 50 - Math.round(cantidad / 50)) < 1e-9;
  if (unidad === "g" && redonda) return { cantidad: cantidad / 1000, unidad: "kg" };
  if (unidad === "ml" && redonda) return { cantidad: cantidad / 1000, unidad: "l" };
  return { cantidad, unidad };
}

export function escalarIngrediente(ing: Ingrediente, factor: number, idioma: Idioma = "es"): Ingrediente {
  if (ing.fijo || factor === 1) return { ...ing };
  const base = aBase(ing.cantidad * factor, ing.unidad);
  const l = legible(redondear(base.cantidad, base.unidad), base.unidad);
  return { ...ing, cantidad: l.cantidad, unidad: l.unidad, nombre: escalarParentesis(ing, factor, idioma) };
}

/** Lo que dice que un paréntesis describe cada pieza, no el total: «(unos 55 g cada uno)». */
const POR_PIEZA = /\b(cada|each|apiece|c\/u|por (pieza|unidad)|per piece)\b/i;
const TOTAL = /\b(en total|in total|total)\b/i;
/** Una cifra (o un rango) y lo que la sigue: «unos 3 aguacates», «40 g», «5 a 7 limas», «35 °C». */
const CIFRA_EN_PARENTESIS =
  /(?<![\d.,º°/])(\d+(?:[.,]\d+)?)(?:(\s*(?:a|-|–|to)\s*)(\d+(?:[.,]\d+)?))?(\s*)(°|º|%|cm|mm|h|min|minutos?|minutes?|horas?|hours?|d[ií]as?|days?|s|seg|segundos?|seconds?|kg|g|ml|l)?(?![\p{L}\d])/giu;
const NO_ES_CANTIDAD = /^(°|º|%|cm|mm|h|min|minutos?|minutes?|horas?|hours?|d[ií]as?|days?|s|seg|segundos?|seconds?)$/i;

/** «35 °C», «24 h», «n.º 0» o «0000» (una harina) no son cantidades. */
function esCantidad(m: RegExpMatchArray, dentro: string): boolean {
  if (/^0\d|^0$/.test(m[1])) return false;
  if (/n\.?\s*º\s*$|n[uú]m\.?\s*$/i.test(dentro.slice(0, m.index))) return false;
  if (/^\s*(°|º|grados|degrees|%)/i.test(dentro.slice(m.index! + m[0].length))) return false;
  return !NO_ES_CANTIDAD.test(m[5] ?? "");
}
const PLURAL = "\u0000";
/** Plural sencillo; las abreviaturas («ud», «pcs») se dejan como están. */
function plural(palabra: string, idioma: Idioma): string {
  if (/^(ud|uds|pcs?|g|kg|ml|l)$/i.test(palabra)) return palabra;
  if (idioma === "en") return /[^aeiou]y$/i.test(palabra) ? palabra.slice(0, -1) + "ies" : /(s|x|ch|sh)$/i.test(palabra) ? palabra + "es" : palabra + "s";
  if (/[aeiouáéó]$/i.test(palabra)) return palabra + "s";
  if (/z$/i.test(palabra)) return palabra.slice(0, -1) + "ces";
  return palabra.replace(/([áéíóú])([nsl])$/i, (_, v: string, c: string) => v.normalize("NFD")[0] + c) + "es";
}
const APROXIMADO = /(unos|unas|about|around|aprox\.?|approx\.?|~|≈)\s*$/i;

/**
 * Escala las cantidades que van entre paréntesis en el nombre: «aguacates (unos 3)» ×2 → «(unos 6)»,
 * «harina (40 g para rebozar y 15 g para la salsa)» ×2 → «(80 g … y 30 g …)». No toca temperaturas,
 * medidas ni tiempos, ni lo que describe cada pieza. Si no se puede saber si un peso es por pieza
 * o del total («2 cebollas (300 g)»), quita el paréntesis antes que dejar un número falso.
 */
export function escalarParentesis(ing: Ingrediente, factor: number, idioma: Idioma = "es"): string {
  return ing.nombre
    .replace(/\s*\(([^)]*)\)/g, (entero: string, dentro: string) => {
      if (POR_PIEZA.test(dentro)) return entero;
      const cifras = [...dentro.matchAll(CIFRA_EN_PARENTESIS)].filter((m) => esCantidad(m, dentro));
      if (!cifras.length) return entero;
      const conPeso = cifras.some((m) => m[5]);
      if (ing.unidad === "ud" && conPeso && !TOTAL.test(dentro)) return ing.cantidad === 1 ? entero : "";
      let i = 0;
      const nuevo = dentro.replace(CIFRA_EN_PARENTESIS, (todo: string, a: string, sep: string | undefined, b: string | undefined, esp: string, unidad: string | undefined, pos: number) => {
        if (!cifras.some((m) => m.index === pos)) return todo;
        i++;
        const aproximado = APROXIMADO.test(dentro.slice(0, pos));
        const escala = (n: string) => {
          const v = Number(n.replace(",", ".")) * factor;
          if (unidad) return formatoNumero(redondear(v, unidad.toLowerCase() as Unidad), idioma);
          return aproximado ? String(Math.max(1, Math.round(v))) : formatoNumero(redondear(v, "ud"), idioma, true);
        };
        const nuevoValor = escala(a);
        // «(1 lima)» ×2 → «(2 limas)»: la palabra de detrás pasa a plural.
        const masDeUno = (aproximado ? Math.round(factor) : redondear(factor, "ud")) > 1;
        const marca = a === "1" && !b && !unidad && masDeUno ? PLURAL : "";
        return `${nuevoValor}${b ? `${sep}${escala(b)}` : ""}${esp}${unidad ?? ""}${marca}`;
      });
      const conPlural = nuevo.replace(new RegExp(`${PLURAL}(\\s+)(\\p{L}+)`, "gu"), (_, s: string, w: string) => s + plural(w, idioma)).replaceAll(PLURAL, "");
      return i ? entero.replace(dentro, conPlural) : entero;
    })
    .trim();
}

/** Devuelve una copia de la receta para otro número de raciones. */
export function escalar(receta: Receta, raciones: number): Receta {
  if (!(raciones > 0)) throw new Error(receta.idioma === "en" ? "Servings must be a number above 0." : "Las raciones tienen que ser un número mayor que 0.");
  const factor = raciones / receta.meta.raciones;
  return {
    ...receta,
    meta: { ...receta.meta, raciones },
    ingredientes: receta.ingredientes.map((i) => escalarIngrediente(i, factor, receta.idioma)),
  };
}

/** «1,5» en español, «1.5» en inglés; con `fracciones`, ½ ¼ ¾ (para unidades: «1½ cebollas»). */
export function formatoNumero(n: number, idioma: Idioma = "es", fracciones = false): string {
  const entero = Math.floor(n);
  const resto = Math.round((n - entero) * 100) / 100;
  const frac: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
  if (fracciones && frac[String(resto)]) return (entero ? String(entero) : "") + frac[String(resto)];
  const s = String(Math.round(n * 100) / 100);
  return idioma === "es" ? s.replace(".", ",") : s;
}

/** Cantidad para leer: «1,5 l» en vez de «1500 ml» (solo al mostrar; los archivos no cambian). */
export function formatoCantidad(ing: Pick<Ingrediente, "cantidad" | "unidad">, idioma: Idioma = "es"): string {
  if (ing.unidad === "ud") return formatoNumero(ing.cantidad, idioma, true);
  const l = legible(ing.cantidad, ing.unidad);
  return `${formatoNumero(l.cantidad, idioma)} ${l.unidad}`;
}
