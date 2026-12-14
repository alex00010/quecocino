/**
 * `quecocino arregla`: corrige lo que tiene un solo arreglo posible (unidades, °F, conversiones exactas)
 * y propone el resto sin tocarlo («una pizca» → 1 g, que alguien tiene que comprobar).
 */
import { sinAcentos } from "./alergenos.js";
import { nombreBase } from "./compra.js";
import { formatoNumero, redondear } from "./escala.js";
import { leerNumero, leerReceta, UNIDADES } from "./leer.js";
import { aCelsius, esEquivalenciaAparte } from "./medidas.js";
import type { Idioma } from "./tipos.js";
import { MEDIDAS_CASERAS, PIEZAS } from "./vocabulario.js";

export interface Cambio {
  linea: number;
  antes: string;
  despues: string;
  /** Por qué, o qué hay que comprobar. */
  nota: string;
}

export interface Arreglo {
  texto: string;
  cambios: Cambio[];
  sugerencias: Cambio[];
}

/** Líquidos: para ellos, cucharada → ml es exacto. */
const LIQUIDO =
  /^(aceite|vinagre|agua|leche|vino|caldo|zumo|salsa de soja|nata|licor|brandy|ron|cerveza|oil|olive oil|vinegar|water|milk|wine|stock|broth|juice|soy sauce|cream|rum)\b/;

/** Equivalencias que alguien tiene que comprobar: se proponen, no se aplican. */
const PROPUESTAS: { si: RegExp; ingrediente?: RegExp; cantidad: number; unidad: "g" | "ml"; nota: { es: string; en: string } }[] = [
  { si: /^(pizcas?|pinch(es)?)$/, cantidad: 1, unidad: "g", nota: { es: "una pizca ronda 0,5-1 g; 1 g es lo que marca una báscula de cocina", en: "a pinch is 0.5-1 g; 1 g is what a kitchen scale reads" } },
  { si: /^(chorritos?|chorro|splash)$/, cantidad: 10, unidad: "ml", nota: { es: "un chorrito ronda los 10 ml", en: "a splash is about 10 ml" } },
  { si: /^(nuez|knob)$/, ingrediente: /mantequilla|butter/, cantidad: 10, unidad: "g", nota: { es: "una nuez de mantequilla ronda los 10 g", en: "a knob of butter is about 10 g" } },
  { si: /^(cucharadas?|cdas?|tbsps?|tablespoons?)$/, ingrediente: /^(sal|salt)\b/, cantidad: 18, unidad: "g", nota: { es: "una cucharada de sal ≈ 18 g", en: "1 tbsp salt ≈ 18 g" } },
  { si: /^(cucharadas?|cdas?|tbsps?|tablespoons?)$/, ingrediente: /^(azucar|sugar)\b/, cantidad: 12, unidad: "g", nota: { es: "una cucharada de azúcar ≈ 12 g", en: "1 tbsp sugar ≈ 12 g" } },
  { si: /^(cucharadas?|cdas?|tbsps?|tablespoons?)$/, ingrediente: /^(harina|flour)\b/, cantidad: 8, unidad: "g", nota: { es: "una cucharada de harina ≈ 8 g", en: "1 tbsp flour ≈ 8 g" } },
  { si: /^(cucharaditas?|cdtas?|tsps?|teaspoons?)$/, ingrediente: /^(sal|salt)\b/, cantidad: 6, unidad: "g", nota: { es: "una cucharadita de sal ≈ 6 g", en: "1 tsp salt ≈ 6 g" } },
  { si: /^(tazas?|cups?)$/, ingrediente: /^(harina|flour)\b/, cantidad: 125, unidad: "g", nota: { es: "una taza de harina ≈ 125 g", en: "1 cup flour ≈ 125 g" } },
  { si: /^(tazas?|cups?)$/, ingrediente: /^(azucar|sugar)\b/, cantidad: 200, unidad: "g", nota: { es: "una taza de azúcar ≈ 200 g", en: "1 cup sugar ≈ 200 g" } },
  { si: /^(tazas?|cups?)$/, cantidad: 240, unidad: "ml", nota: { es: "una taza de EE. UU. son 240 ml; si es sólido, mejor pesarlo", en: "a US cup is 240 ml; weigh it if it's solid" } },
];

/** Vago en el nombre del ingrediente → cantidad propuesta. */
const VAGO_EN_NOMBRE: { re: RegExp; ingrediente?: RegExp; cantidad: number; unidad: "g" | "ml"; nota: { es: string; en: string } }[] = [
  { re: /^(una\s+pizca\s+de|a\s+pinch\s+of)\s+/i, cantidad: 1, unidad: "g", nota: PROPUESTAS[0].nota },
  { re: /^(un\s+chorrito\s+de|a\s+splash\s+of)\s+/i, cantidad: 10, unidad: "ml", nota: PROPUESTAS[1].nota },
  { re: /^(una\s+nuez\s+de|a\s+knob\s+of)\s+/i, cantidad: 10, unidad: "g", nota: PROPUESTAS[2].nota },
];

function celdas(linea: string): string[] | null {
  const l = linea.trim();
  if (!l.startsWith("|")) return null;
  return l.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
}

const fila = (c: string[]) => `| ${c.join(" | ")} |`;

/** Arregla una receta. No escribe nada: devuelve el texto nuevo y lo que ha cambiado. */
export function arreglar(texto: string, ruta: string): Arreglo {
  const r = leerReceta(texto, ruta);
  const idioma: Idioma = r.idioma;
  const en = idioma === "en";
  const t = (es: string, ing: string) => (en ? ing : es);
  const num = (n: number) => formatoNumero(n, idioma);
  const fin = texto.includes("\r\n") ? "\r\n" : "\n";
  const lineas = texto.split(/\r?\n/);
  // Las líneas que da el lector cuentan desde 1 sobre el texto sin BOM; coinciden con este split.
  const cambios: Cambio[] = [];
  const sugerencias: Cambio[] = [];
  const ud = en ? "pcs" : "ud";

  for (const ing of r.ingredientes) {
    const n = ing.linea - 1;
    const original = lineas[n];
    const c = celdas(original ?? "");
    if (!c || c.length < 3) continue;
    let [cantidad, unidad] = c;
    let nombre = c.slice(2).join(" | ");
    const notas: string[] = [];
    const fijo = cantidad.startsWith("=") ? "=" : "";
    let numero = cantidad.replace(/^=/, "").trim();

    // «200 g» o «200g» en la columna de la cantidad, con la unidad vacía.
    const pegada = /^(\d+(?:[.,]\d+)?|\d+\/\d+)\s*([a-zA-Zñ]+\.?)$/.exec(numero);
    if (pegada && !unidad) {
      numero = pegada[1];
      unidad = pegada[2];
      notas.push(t("número y unidad, cada uno en su columna", "number and unit in their own columns"));
    }

    const u = unidad.toLowerCase().replace(/\.$/, "");
    const valor = leerNumero(numero);
    const base = sinAcentos(nombreBase(nombre));
    if (UNIDADES[u]) {
      const canonica = UNIDADES[u] === "ud" ? ud : UNIDADES[u];
      if (unidad !== canonica && !(en && UNIDADES[u] === "ud" && u === "ud")) {
        unidad = canonica;
        notas.push(t(`unidad «${canonica}»`, `unit «${canonica}»`));
      }
    } else if (PIEZAS[u] && !Number.isNaN(valor)) {
      const pieza = PIEZAS[u][idioma];
      if (!sinAcentos(nombre.toLowerCase()).includes(sinAcentos(pieza).slice(0, -1))) {
        nombre = en ? `${nombre} ${pieza}` : `${pieza} de ${nombre}`;
      }
      unidad = ud;
      notas.push(t(`las piezas se cuentan con «${ud}»`, `pieces are counted with «${ud}»`));
    } else if (MEDIDAS_CASERAS[u] && !Number.isNaN(valor)) {
      const medida = MEDIDAS_CASERAS[u];
      const exacta = medida.factor && medida.a && !medida.aproximada;
      const esLiquido = LIQUIDO.test(base);
      // Peso de una onza: exacto salvo en líquidos, donde suele querer decir onza líquida.
      const ambigua = (u === "oz" || /^(onzas?|ounces?)$/.test(u)) && esLiquido;
      const cucharada = medida.a === "ml" && !medida.aproximada;
      if (exacta && !ambigua && (!cucharada || esLiquido || /^(cl|dl|fl\.? oz)$/.test(u))) {
        numero = num(redondear(valor * medida.factor!, medida.a!));
        unidad = medida.a!;
        notas.push(`${c[0].replace(/^=/, "")} ${c[1]} = ${numero} ${unidad}`);
      } else {
        const propuesta = PROPUESTAS.find((p) => p.si.test(u) && (!p.ingrediente || p.ingrediente.test(base)));
        if (propuesta || (medida.factor && medida.a)) {
          const cant = propuesta ? propuesta.cantidad * valor : valor * medida.factor!;
          const uni = propuesta?.unidad ?? medida.a!;
          sugerencias.push({
            linea: ing.linea,
            antes: original,
            despues: fila([fijo + num(redondear(cant, uni)), uni, nombre]),
            nota: propuesta ? propuesta.nota[idioma] : medida.pista[idioma],
          });
        }
      }
    }

    // «una pizca de sal» como nombre, sin cantidad: se propone.
    if (!numero || Number.isNaN(leerNumero(numero))) {
      const vago = VAGO_EN_NOMBRE.find((v) => v.re.test(nombre));
      if (vago) {
        sugerencias.push({
          linea: ing.linea,
          antes: original,
          despues: fila([fijo + num(vago.cantidad), vago.unidad, nombre.replace(vago.re, "")]),
          nota: vago.nota[idioma],
        });
      }
    }
    // «1.500» puede ser mil quinientos o uno y medio: no se adivina.
    if (/^\d{1,3}(\.\d{3})+$/.test(numero)) {
      sugerencias.push({
        linea: ing.linea,
        antes: original,
        despues: fila([fijo + numero.replace(/\./g, ""), unidad, nombre]),
        nota: t(`si era un decimal, es ${num(Number(numero))}`, `if it was a decimal, it's ${Number(numero)}`),
      });
    }

    const nueva = fila([fijo + numero, unidad, nombre]);
    if (notas.length && nueva !== original.trim()) {
      lineas[n] = nueva;
      cambios.push({ linea: ing.linea, antes: original, despues: nueva, nota: notas.join("; ") });
    }
  }

  // °F en los pasos: la conversión es aritmética.
  for (const p of r.pasos) {
    const n = p.linea - 1;
    const original = lineas[n];
    if (!original) continue;
    const nueva = original.replace(
      /(?<![\d.,])(\d{2,3})\s*(?:°|º)\s*F\b|(?<![\d.,])(\d{2,3})\s*(?:degrees?\s+)?fahrenheit\b/gi,
      (todo: string, a: string | undefined, b: string | undefined, pos: number) =>
        esEquivalenciaAparte(original, pos) ? todo : `${aCelsius(Number(a ?? b))} °C`,
    );
    if (nueva !== original) {
      lineas[n] = nueva;
      cambios.push({ linea: p.linea, antes: original, despues: nueva, nota: t("°F a °C", "°F to °C") });
    }
  }

  return { texto: lineas.join(fin), cambios, sugerencias };
}
