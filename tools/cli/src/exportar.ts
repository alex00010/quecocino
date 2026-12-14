import { formatoCantidad } from "./escala.js";
import { origenTexto } from "./origen.js";
import type { Idioma, Ingrediente, Receta } from "./tipos.js";

export const LICENCIA_RECETAS = "https://creativecommons.org/publicdomain/zero/1.0/";

/** Minutos → duración ISO 8601 («PT1H15M»). */
export function duracionIso(minutos: number): string {
  const m = Math.max(0, Math.round(minutos));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h && !r) return "PT0M";
  return `PT${h ? `${h}H` : ""}${r ? `${r}M` : ""}`;
}

export function tiempoTotal(r: Receta): number {
  const t = r.meta.tiempo;
  return t.preparacion + t.coccion + t.reposo;
}

export function lineaIngrediente(i: Ingrediente, idioma: Idioma = "es"): string {
  return `${formatoCantidad(i, idioma)} ${i.nombre}`.trim();
}

const DIETAS: Record<string, string> = {
  vegetariana: "https://schema.org/VegetarianDiet",
  vegetarian: "https://schema.org/VegetarianDiet",
  vegana: "https://schema.org/VeganDiet",
  vegan: "https://schema.org/VeganDiet",
  "sin gluten": "https://schema.org/GlutenFreeDiet",
  "gluten-free": "https://schema.org/GlutenFreeDiet",
  "sin lactosa": "https://schema.org/LowLactoseDiet",
};

export interface OpcionesJsonLd {
  /** URL pública de la receta (para `url` y `@id`). */
  url?: string;
  /** URL de la imagen de la receta. */
  imagen?: string;
  /** Varias imágenes (Google recomienda 16:9, 4:3 y 1:1). */
  imagenes?: string[];
}

/** Receta → objeto schema.org/Recipe (JSON-LD). Importable por gestores que leen schema.org. */
export function aJsonLd(r: Receta, op: OpcionesJsonLd = {}): Record<string, unknown> {
  const dietas = [...new Set(r.meta.etiquetas.map((e) => DIETAS[e]).filter(Boolean))];
  const obj: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: r.meta.titulo,
    description: limpiarMarkdown(r.descripcion).replace(/\s+/g, " ").trim() || undefined,
    inLanguage: r.idioma,
    author: r.meta.autor
      ? { "@type": "Person", name: r.meta.autor, url: `https://github.com/${r.meta.autor}` }
      : undefined,
    recipeYield: [String(r.meta.raciones), `${r.meta.raciones} ${r.idioma === "en" ? "servings" : "raciones"}`],
    prepTime: duracionIso(r.meta.tiempo.preparacion),
    cookTime: duracionIso(r.meta.tiempo.coccion),
    totalTime: duracionIso(tiempoTotal(r)),
    recipeCategory: r.meta.categoria || undefined,
    recipeCuisine: origenTexto(r.meta.region, r.meta.pais) || undefined,
    keywords: r.meta.etiquetas.join(", ") || undefined,
    suitableForDiet: dietas.length ? dietas : undefined,
    recipeIngredient: r.ingredientes.map((i) => limpiarMarkdown(lineaIngrediente(i, r.idioma))),
    tool: r.utensilios.length ? r.utensilios.map((u) => ({ "@type": "HowToTool", name: u })) : undefined,
    recipeInstructions: r.pasos.map((p, n) => ({
      "@type": "HowToStep",
      position: n + 1,
      text: limpiarMarkdown(p.texto),
    })),
    isBasedOn: r.meta.referencias.length ? r.meta.referencias : undefined,
    license: LICENCIA_RECETAS,
    url: op.url,
    image: op.imagenes ?? op.imagen,
  };
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
  return obj;
}

export function limpiarMarkdown(t: string): string {
  return t
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`(.+?)`/g, "$1")
    .replace(/\[(.+?)\]\((.+?)\)/g, "$1");
}

/** Forma de datos estable para la web, el MCP y cualquiera que quiera los datos. */
export function aDatos(r: Receta) {
  return {
    slug: r.slug,
    idioma: r.idioma,
    ruta: r.ruta,
    titulo: r.meta.titulo,
    descripcion: r.descripcion,
    raciones: r.meta.raciones,
    tiempo: { ...r.meta.tiempo, activo: r.meta.tiempo.preparacion + r.meta.tiempo.coccion, total: tiempoTotal(r) },
    dificultad: r.meta.dificultad,
    categoria: r.meta.categoria,
    region: r.meta.region ?? null,
    pais: r.meta.pais ?? null,
    etiquetas: r.meta.etiquetas,
    autor: r.meta.autor,
    cocinada_por: r.meta.cocinadaPor,
    referencias: r.meta.referencias,
    ingredientes: r.ingredientes.map((i) => ({
      cantidad: i.cantidad,
      unidad: i.unidad,
      nombre: i.nombre,
      fijo: i.fijo,
      grupo: i.grupo ?? null,
    })),
    utensilios: r.utensilios,
    pasos: r.pasos.map((p) => ({ texto: limpiarMarkdown(p.texto), minutos: p.minutos ?? null, temperaturas: p.temperaturas })),
    notas: r.notas,
  };
}

export type DatosReceta = ReturnType<typeof aDatos>;
