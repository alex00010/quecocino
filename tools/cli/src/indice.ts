import type { Receta } from "./tipos.js";

const INICIO = "<!-- recetas:inicio -->";
const FIN = "<!-- recetas:fin -->";

function min(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Tabla Markdown de recetas agrupadas por país. */
export function tablaIndice(recetas: Receta[]): string {
  const porPais = new Map<string, Receta[]>();
  for (const r of recetas.filter((x) => x.idioma === "es")) {
    const p = r.meta.pais || "Otros";
    porPais.set(p, [...(porPais.get(p) ?? []), r]);
  }
  const paises = [...porPais.keys()].sort((a, b) => (porPais.get(b)!.length - porPais.get(a)!.length) || a.localeCompare(b, "es"));
  const out: string[] = [];
  for (const p of paises) {
    const rs = porPais.get(p)!.sort((a, b) => a.meta.titulo.localeCompare(b.meta.titulo, "es"));
    out.push(`**${p}** (${rs.length})`, "", "| Receta | Región | En la cocina | Espera | Dificultad | Contrastada con | Tests |", "|---|---|---:|---:|:---:|:---:|:---:|");
    for (const r of rs) {
      const m = r.meta;
      // Sin tests no se pone un 0: la receta está esperando el primero.
      const tests = m.cocinadaPor.length ? String(m.cocinadaPor.length) : "pendiente";
      const contrastada = m.referencias.length ? `${m.referencias.length} recetas` : "";
      out.push(
        `| [${m.titulo}](${r.ruta}) | ${m.region ?? ""} | ${min(m.tiempo.preparacion + m.tiempo.coccion)} | ${m.tiempo.reposo ? min(m.tiempo.reposo) : ""} | ${"●".repeat(m.dificultad || 0)} | ${contrastada} | ${tests} |`,
      );
    }
    out.push("");
  }
  const ingles = recetas.filter((x) => x.idioma === "en").sort((a, b) => a.meta.titulo.localeCompare(b.meta.titulo, "en"));
  if (ingles.length) {
    out.push(`**In English** (${ingles.length})`, "", ingles.map((r) => `[${r.meta.titulo}](${r.ruta})`).join(" · "), "");
  }
  return out.join("\n").trim();
}

/** Sustituye lo que haya entre las marcas. Devuelve null si faltan las marcas. */
export function conIndice(texto: string, recetas: Receta[]): string | null {
  const a = texto.indexOf(INICIO);
  const b = texto.indexOf(FIN);
  if (a === -1 || b === -1 || b < a) return null;
  return `${texto.slice(0, a + INICIO.length)}\n${tablaIndice(recetas)}\n${texto.slice(b)}`;
}
