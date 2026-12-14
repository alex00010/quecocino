import { tiempoTotal } from "./exportar.js";
import type { Ingrediente, Receta } from "./tipos.js";

/** Separa «aceite de oliva virgen extra (para freír), templado» en nombre y nota. */
export function partesNombre(nombre: string): { nombre: string; nota?: string } {
  const notas: string[] = [];
  let base = nombre.replace(/\(([^)]*)\)/g, (_, n: string) => {
    notas.push(n.trim());
    return "";
  });
  const coma = base.indexOf(",");
  if (coma !== -1) {
    notas.push(base.slice(coma + 1).trim());
    base = base.slice(0, coma);
  }
  base = base.replace(/\s+/g, " ").trim();
  const nota = notas.filter(Boolean).join("; ");
  return nota ? { nombre: base, nota } : { nombre: base };
}

function limpiar(t: string): string {
  // Caracteres con significado en Cooklang dentro de texto libre.
  return t.replace(/[@#~{}]/g, "").replace(/\s+/g, " ").trim();
}

function ingredienteCook(i: Ingrediente): string {
  const { nombre, nota } = partesNombre(i.nombre);
  const cantidad = `${i.fijo ? "=" : ""}${String(i.cantidad)}`;
  const unidad = i.unidad === "ud" ? "" : `%${i.unidad}`;
  return `@${limpiar(nombre)}{${cantidad}${unidad}}${nota ? `(${limpiar(nota).replace(/[()]/g, "")})` : ""}`;
}

/** Marca los tiempos sencillos («20 min») como temporizadores de Cooklang. */
function temporizadores(texto: string): string {
  return texto.replace(
    /(?<![\d.,–-])(\d+(?:[.,]\d+)?)\s*(min(?:utos?)?|minutes?|h|horas?|hours?)\b(?!\s*(?:-|–|a\s+\d))/gi,
    (_, n: string, u: string) => `~{${n.replace(",", ".")}%${/^h/i.test(u) ? "hours" : "minutes"}}`,
  );
}

function yamlTexto(v: string): string {
  return /^[\w áéíóúüñÁÉÍÓÚÜÑ.·-]+$/.test(v) ? v : JSON.stringify(v);
}

/**
 * Receta → archivo .cook (spec actual de Cooklang, con front matter YAML).
 * Los ingredientes se declaran en un primer paso «= Ingredientes» y luego van
 * los pasos tal cual: así la lista de la compra y el escalado de CookCLI son exactos
 * sin tener que adivinar en qué frase aparece cada ingrediente.
 */
export function aCooklang(r: Receta): string {
  const fm: string[] = ["---"];
  fm.push(`title: ${yamlTexto(r.meta.titulo)}`);
  fm.push(`servings: ${r.meta.raciones}`);
  fm.push(`time.prep: ${r.meta.tiempo.preparacion} minutes`);
  fm.push(`time.cook: ${r.meta.tiempo.coccion} minutes`);
  fm.push(`time: ${tiempoTotal(r)} minutes`);
  if (r.meta.dificultad) fm.push(`difficulty: ${r.meta.dificultad}`);
  if (r.meta.categoria) fm.push(`course: ${yamlTexto(r.meta.categoria)}`);
  const cocina = [r.meta.pais, r.meta.region].filter(Boolean).join(" · ");
  if (cocina) fm.push(`cuisine: ${yamlTexto(cocina)}`);
  if (r.meta.etiquetas.length) fm.push(`tags: [${r.meta.etiquetas.map(yamlTexto).join(", ")}]`);
  if (r.meta.autor) fm.push(`author: ${yamlTexto(r.meta.autor)}`);
  fm.push(`locale: ${r.idioma === "en" ? "en_US" : "es_ES"}`);
  fm.push(`source: ${yamlTexto("quecocino (CC0)")}`);
  fm.push("---");

  const out: string[] = [fm.join("\n"), ""];
  if (r.descripcion) out.push(`> ${limpiar(r.descripcion)}`, "");

  out.push(`= ${r.idioma === "en" ? "Ingredients" : "Ingredientes"}`, "");
  const grupos = new Map<string, Ingrediente[]>();
  for (const i of r.ingredientes) {
    const g = i.grupo ?? "";
    grupos.set(g, [...(grupos.get(g) ?? []), i]);
  }
  for (const [g, ings] of grupos) {
    const prefijo = g ? `${limpiar(g)}: ` : "";
    out.push(`${prefijo}${ings.map(ingredienteCook).join(", ")}.`, "");
  }
  if (r.utensilios.length) {
    out.push(r.utensilios.map((u) => `#${limpiar(u)}{}`).join(", ") + ".", "");
  }

  out.push(`= ${r.idioma === "en" ? "Steps" : "Pasos"}`, "");
  for (const p of r.pasos) out.push(temporizadores(limpiar(p.texto.replace(/\*\*|`/g, ""))), "");
  if (r.notas) out.push(`> ${limpiar(r.notas)}`, "");
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}
