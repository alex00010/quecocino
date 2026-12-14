import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { receta, recetaEn, TABLA, PASO } from "./recetas-de-prueba.mjs";

const BIN = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "bin.js");
const correr = (args, cwd) => {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8", env: { ...process.env, NO_COLOR: "1", GITHUB_ACTIONS: "" } });
  return { codigo: r.status, salida: r.stdout + r.stderr };
};
const carpeta = (archivos) => {
  const dir = mkdtempSync(join(tmpdir(), "quecocino-cli-"));
  for (const [nombre, texto] of Object.entries(archivos)) writeFileSync(join(dir, nombre), texto);
  return dir;
};

test("--help: bilingüe, con todas las órdenes y sus alias", () => {
  const { codigo, salida } = correr(["--help"]);
  assert.equal(codigo, 0);
  for (const t of ["lint", "arregla", "fix", "escala", "scale", "compra", "shop", "exporta", "export", "nueva", "new", "web", "indice", "--strict", "--output", "--to", "--dry-run"]) {
    assert.ok(salida.includes(t), t);
  }
  assert.doesNotMatch(salida, /—/);
  assert.equal(correr(["lint", "--help"]).salida, salida);
});

test("resumen con singular y plural bien puestos", () => {
  const dir = carpeta({ "una.md": receta(TABLA.replace("| 1 | g | sal |", "| 1 | g | sal al gusto |")) });
  const { codigo, salida } = correr(["lint", "."], dir);
  assert.equal(codigo, 1);
  assert.match(salida, /1 receta · 1 error · 0 avisos/);
  const ok = carpeta({ "a.md": receta(), "b.md": receta().replace("titulo: Prueba", "titulo: Otra") });
  assert.match(correr(["lint", "."], ok).salida, /2 recetas · 0 errores · 0 avisos/);
});

test("en un recetario en inglés el resumen sale en inglés", () => {
  const dir = carpeta({ "test.md": recetaEn() });
  assert.match(correr(["lint", "."], dir).salida, /1 recipe · 0 errors · 0 warnings/);
});

test("alias en inglés de las opciones: --strict, --format, --to, --output", () => {
  const dir = carpeta({ "p.md": receta().replace("cocinada_por: [alguien]", "cocinada_por: []") });
  assert.equal(correr(["lint", ".", "--strict"], dir).codigo, 1);
  assert.equal(correr(["lint", ".", "--estricto"], dir).codigo, 1);
  const json = correr(["lint", ".", "--format", "json"], dir);
  assert.equal(JSON.parse(json.salida)[0].problemas.length, 0);
  assert.match(correr(["export", "p.md", "--to", "cooklang"], dir).salida, /^---\ntitle: Prueba/);
  const web = correr(["web", ".", "--output", "sitio"], dir);
  assert.equal(web.codigo, 0, web.salida);
  assert.match(readFileSync(join(dir, "sitio", "index.html"), "utf8"), /<html/);
});

test("opciones y órdenes desconocidas: código 2 y mensaje claro", () => {
  const a = correr(["lint", "--nada"]);
  assert.equal(a.codigo, 2);
  assert.match(a.salida, /Opción desconocida · unknown option: --nada/);
  const b = correr(["cocina"]);
  assert.equal(b.codigo, 2);
  assert.match(b.salida, /Orden desconocida/);
});

test("arregla: corrige lo inequívoco, propone lo demás y deja la receta pasando el linter", () => {
  const sucia = receta("| 2 | UDS | huevos |\n| 1 | cucharada | aceite |\n| 2 | gramos | sal |\n| 2 | dientes | ajo |", PASO + "\n2. Añade el ajo.");
  const dir = carpeta({ "p.md": sucia });
  const prueba = correr(["fix", "p.md", "--dry-run"], dir);
  assert.match(prueba.salida, /4 cambios posibles/);
  assert.equal(readFileSync(join(dir, "p.md"), "utf8"), sucia, "--dry-run no escribe");
  const r = correr(["arregla", "p.md"], dir);
  assert.match(r.salida, /4 cambios hechos · 0 propuestas/);
  const limpia = readFileSync(join(dir, "p.md"), "utf8");
  assert.match(limpia, /\| 15 \| ml \| aceite \|/);
  assert.match(limpia, /\| 2 \| ud \| dientes de ajo \|/);
  assert.equal(correr(["lint", "p.md"], dir).codigo, 0);
});

test("escala y compra desde la línea de órdenes", () => {
  const dir = carpeta({ "p.md": receta("| 900 | g | aguacates (unos 3) |\n" + TABLA, PASO + "\n2. Añade los aguacates.") });
  const e = correr(["scale", "p.md", "4"], dir);
  assert.match(e.salida, /Prueba · 4 raciones/);
  assert.match(e.salida, /1,8 kg  aguacates \(unos 6\)/);
  assert.match(correr(["shop", "p.md:3"], dir).salida, /3  huevos/);
});
