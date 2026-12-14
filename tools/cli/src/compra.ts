import { aBase, escalar, legible, redondear } from "./escala.js";
import type { Receta, Unidad } from "./tipos.js";

export interface LineaCompra {
  nombre: string;
  cantidad: number;
  unidad: Unidad;
  recetas: string[];
}

/** «Aceite de oliva virgen extra (para freír), templado» → «aceite de oliva virgen extra». */
export function nombreBase(nombre: string): string {
  return nombreVisible(nombre).toLowerCase();
}

/** Igual que `nombreBase` pero respetando mayúsculas («huevos L»). */
export function nombreVisible(nombre: string): string {
  return nombre
    .replace(/\(.*?\)/g, "")
    .split(/[,;]/)[0]
    .replace(/\s+/g, " ")
    .trim();
}

/** Nombres distintos para lo mismo en la tienda (sin tildes, en minúsculas). */
const SINONIMOS: [RegExp, string][] = [
  [/^azucar (blanco|blanca|blanquilla|comun|granulado|granulada|refinado|refinada)$/, "azucar"],
  [/^(white|granulated) sugar$/, "sugar"],
  [/^sal (fina|de mesa|comun)$/, "sal"],
  [/^(fine|table) salt$/, "salt"],
  [/^(aove|aceite de oliva virgen extra)$/, "aceite de oliva virgen extra"],
  [/^(evoo|extra[- ]virgin olive oil)$/, "extra virgin olive oil"],
  [/^harina( de trigo)?( comun| normal| de todo uso)?$/, "harina de trigo"],
  [/^(plain|all-purpose|all purpose) flour$|^flour$/, "plain flour"],
  [/^pimienta( negra)? molida$|^pimienta negra$/, "pimienta negra"],
  [/^(ground )?black pepper$/, "black pepper"],
  [/^(dientes? de )?ajos?$/, "ajo"],
  [/^garlic( cloves?)?$/, "garlic"],
];

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Singular aproximado palabra a palabra: «tomates» y «tomate», «limones» y «limón» dan lo mismo. */
const singular = (w: string) => {
  let n = w;
  if (n.length > 4 && n.endsWith("es")) n = n.slice(0, -2);
  else if (n.length > 3 && n.endsWith("s")) n = n.slice(0, -1);
  return n.length > 4 && n.endsWith("e") ? n.slice(0, -1) : n;
};

/** Clave para sumar en la lista de la compra. */
export function claveCompra(nombre: string): string {
  let t = sinTildes(nombreBase(nombre));
  for (const [re, canonico] of SINONIMOS) if (re.test(t)) t = canonico;
  return t.split(" ").map(singular).join(" ");
}

/** El agua del grifo no se compra. */
const AGUA_DEL_GRIFO = /^(agua|water)(\s+(fria|caliente|templada|tibia|hirviendo|del grifo|cold|hot|warm|lukewarm|boiling|tap))?$/;

/**
 * Suma los ingredientes de varias recetas (cada una con sus raciones).
 * Agrupa por nombre (con sinónimos y plurales) y unidad base (g, ml o ud). Lo que se cuenta se redondea
 * hacia arriba: 4½ huevos son 5 en la tienda.
 */
export function listaCompra(pedidos: { receta: Receta; raciones?: number }[]): LineaCompra[] {
  const mapa = new Map<string, LineaCompra>();
  for (const { receta, raciones } of pedidos) {
    const r = raciones ? escalar(receta, raciones) : receta;
    for (const ing of r.ingredientes) {
      if (Number.isNaN(ing.cantidad)) continue;
      if (AGUA_DEL_GRIFO.test(sinTildes(nombreBase(ing.nombre)))) continue;
      const base = aBase(ing.cantidad, ing.unidad);
      const clave = `${claveCompra(ing.nombre)}|${base.unidad}`;
      const visible = nombreVisible(ing.nombre);
      const linea = mapa.get(clave) ?? { nombre: visible, cantidad: 0, unidad: base.unidad, recetas: [] };
      // Entre «azúcar blanco» y «azúcar», el nombre corto.
      if (visible.length < linea.nombre.length) linea.nombre = visible;
      linea.cantidad += base.cantidad;
      if (!linea.recetas.includes(receta.meta.titulo)) linea.recetas.push(receta.meta.titulo);
      mapa.set(clave, linea);
    }
  }
  return [...mapa.values()]
    .map((l) => {
      const cantidad = l.unidad === "ud" ? Math.ceil(l.cantidad - 1e-9) : redondear(l.cantidad, l.unidad);
      const leg = legible(cantidad, l.unidad);
      return { ...l, cantidad: leg.cantidad, unidad: leg.unidad };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
