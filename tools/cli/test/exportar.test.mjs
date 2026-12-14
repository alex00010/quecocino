import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { aCooklang, aJsonLd, conIndice, leerReceta, leerRecetas, PLANTILLA_ES } from "../dist/index.js";
import { PASO, RAIZ, TABLA, leer, receta } from "./recetas-de-prueba.mjs";

const delRepo = (ruta) => leerReceta(readFileSync(join(RAIZ, ruta), "utf8"), ruta);

test("JSON-LD schema.org/Recipe", () => {
  const ld = aJsonLd(delRepo("recetas/es/tortilla-de-patatas.md"), { url: "https://ejemplo.org/r/tortilla-de-patatas.html" });
  assert.equal(ld["@type"], "Recipe");
  assert.equal(ld.prepTime, "PT15M");
  assert.match(ld.totalTime, /^PT(\d+H)?(\d+M)?$/);
  assert.ok(ld.isBasedOn.length >= 3);
  assert.ok(ld.recipeIngredient.some((i) => /^750 g patatas/.test(i)));
  assert.equal(ld.recipeInstructions[0]["@type"], "HowToStep");
  assert.ok(ld.suitableForDiet.includes("https://schema.org/VegetarianDiet"));
});

test("JSON-LD sin Markdown en la descripción ni en los ingredientes", () => {
  const t = receta("| 2 | ud | huevos **gordos** |\n| 15 | ml | aceite |\n| 1 | g | sal |", PASO, { descripcion: "Con **mucho** [amor](https://x.org)." });
  const ld = aJsonLd(leer(t));
  assert.equal(ld.recipeIngredient[0], "2 huevos gordos");
  assert.equal(ld.description, "Con mucho amor.");
});

test("las referencias salen en JSON-LD como isBasedOn", () => {
  const t = receta(TABLA, PASO, { fm: "referencias:\n  - https://ejemplo.org/receta\n" });
  assert.deepEqual(aJsonLd(leer(t)).isBasedOn, ["https://ejemplo.org/receta"]);
});

test("el .cook lo entiende el parser oficial de Cooklang", async () => {
  const { CooklangParser } = await import("@cooklang/cooklang");
  for (const idioma of ["es", "en"]) {
    const dir = join(RAIZ, "recetas", idioma);
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".md") && x !== "buscadas.md")) {
      const r = delRepo(`recetas/${idioma}/${f}`);
      const [cook, informe] = new CooklangParser().parse(aCooklang(r));
      assert.equal(cook.servings, r.meta.raciones, f);
      assert.equal(cook.title, r.meta.titulo, f);
      assert.equal(cook.ingredients.length, r.ingredientes.length, `${f}: ${String(informe)}`);
      for (const [n, i] of r.ingredientes.entries()) assert.equal(cook.ingredients[n].quantity.scalable, !i.fijo, `${f}: ${i.nombre}`);
    }
  }
});

test("la plantilla del repo es idéntica a la del paquete", () => {
  const enRepo = join(RAIZ, "plantilla", "receta.md");
  if (existsSync(enRepo)) assert.equal(readFileSync(enRepo, "utf8").replace(/\r\n/g, "\n"), PLANTILLA_ES);
});

test("índice del README", () => {
  const recetas = leerRecetas([join(RAIZ, "recetas")], RAIZ);
  const out = conIndice("a\n<!-- recetas:inicio -->\nviejo\n<!-- recetas:fin -->\nb", recetas);
  assert.match(out, /\]\(recetas\/es\/tortilla-de-patatas\.md\)/);
  assert.ok(!out.includes("viejo"));
  assert.equal(conIndice("sin marcas", recetas), null);
});
