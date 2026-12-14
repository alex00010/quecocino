// Empaqueta las recetas del repo en datos/recetas.json para que el servidor funcione sin red.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leerRecetas, lint, aDatos, alergenosReceta } from "quecocino";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..", "..", "..");
const recetas = leerRecetas([join(raiz, "recetas")], raiz).filter((r) => !lint(r).some((p) => p.gravedad === "error"));
mkdirSync(join(aqui, "..", "datos"), { recursive: true });
writeFileSync(
  join(aqui, "..", "datos", "recetas.json"),
  JSON.stringify({ generado: new Date().toISOString().slice(0, 10), licencia: "CC0-1.0", recetas: recetas.map((r) => ({ ...aDatos(r), alergenos: alergenosReceta(r) })) }),
);
console.log(`datos/recetas.json: ${recetas.length} recetas`);
