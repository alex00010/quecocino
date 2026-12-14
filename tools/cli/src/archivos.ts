import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { leerReceta } from "./leer.js";
import type { Receta } from "./tipos.js";

/** Archivos que no son recetas aunque estén en la carpeta. */
const IGNORADOS = /^(readme|license|licencia|index|buscadas|_.*)\.md$/i;

/** Busca recetas .md en rutas (archivos o carpetas, recursivo). */
export function buscarArchivos(rutas: string[]): string[] {
  const out: string[] = [];
  const visitar = (r: string) => {
    const st = statSync(r);
    if (st.isDirectory()) {
      for (const n of readdirSync(r).sort()) {
        if (n.startsWith(".") || n === "node_modules") continue;
        visitar(join(r, n));
      }
    } else if (r.toLowerCase().endsWith(".md") && !IGNORADOS.test(r.split(/[\\/]/).pop()!)) {
      out.push(r);
    }
  };
  for (const r of rutas) visitar(r);
  return out;
}

/** Lee recetas desde disco. `base` sirve para que las rutas salgan relativas (anotaciones de GitHub). */
export function leerRecetas(rutas: string[], base = process.cwd()): Receta[] {
  return buscarArchivos(rutas).map((archivo) => {
    const rel = relative(base, archivo).split(sep).join("/");
    return leerReceta(readFileSync(archivo, "utf8"), rel.startsWith("..") ? archivo.split(sep).join("/") : rel);
  });
}
