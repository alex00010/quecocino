import { test } from "node:test";
import assert from "node:assert/strict";
import { alergenosDe, choqueConDieta, dietasDe, notasSeguridad } from "../dist/index.js";
import { leer, receta } from "./recetas-de-prueba.mjs";

test("alérgenos por palabras clave, con excepciones", () => {
  assert.deepEqual(alergenosDe("harina de trigo"), ["gluten"]);
  assert.deepEqual(alergenosDe("harina de maíz precocida"), []);
  assert.deepEqual(alergenosDe("leche de coco"), []);
  assert.deepEqual(alergenosDe("leche de almendras"), ["frutos-cascara"]);
  assert.deepEqual(alergenosDe("nuez moscada"), []);
  assert.deepEqual(alergenosDe("mantequilla sin sal"), ["lacteos"]);
  assert.deepEqual(alergenosDe("gambas peladas"), ["crustaceos"]);
  assert.deepEqual(alergenosDe("pan sin gluten"), []);
  assert.ok(alergenosDe("vinagre de Jerez").includes("sulfitos"));
});

test("alérgenos de varias palabras", () => {
  assert.ok(alergenosDe("salsa perrins").includes("pescado"));
  assert.ok(alergenosDe("salsa inglesa").includes("pescado"));
  assert.ok(alergenosDe("masa quebrada").includes("gluten"));
});

test("«verde clara» no es huevo; manteca y crema mexicana son lácteos", () => {
  assert.deepEqual(alergenosDe("puerro, solo la parte blanca y verde clara"), []);
  assert.ok(alergenosDe("2 claras").includes("huevo"));
  assert.deepEqual(alergenosDe("manteca"), ["lacteos"]);
  assert.deepEqual(alergenosDe("manteca de cerdo"), []);
  assert.deepEqual(alergenosDe("crema mexicana"), ["lacteos"]);
  assert.deepEqual(alergenosDe("crema de calabaza"), []);
});

test("notas de seguridad", () => {
  const ids = notasSeguridad(leer(receta("| 300 | g | pollo |\n| 200 | g | arroz |"))).map((n) => n.id);
  assert.ok(ids.includes("aves-74") && ids.includes("arroz-sobras"));
});

test("dietas: etiquetas en los dos idiomas y la manteca rioplatense", () => {
  assert.deepEqual(dietasDe(["Vegana", "sin gluten"]), ["vegana"]);
  assert.deepEqual(dietasDe(["vegetarian"]), ["vegetariana"]);
  assert.equal(choqueConDieta("manteca", "vegetariana"), undefined);
  assert.equal(choqueConDieta("manteca", "vegana"), "manteca");
  assert.equal(choqueConDieta("manteca de cerdo", "vegetariana"), "manteca de cerdo");
  assert.equal(choqueConDieta("tocino de cielo", "vegetariana"), undefined);
  assert.ok(choqueConDieta("tocino de cielo", "vegana"));
  assert.equal(choqueConDieta("crema", "vegana"), "crema");
  assert.equal(choqueConDieta("crema de cacahuete", "vegana"), undefined);
  assert.equal(choqueConDieta("butternut squash", "vegana"), undefined);
  assert.equal(choqueConDieta("eggplant", "vegana"), undefined);
});

test("seguridad: el caldo de pollo no es una pieza de ave", () => {
  const ids = (tabla) => notasSeguridad(leer(receta(tabla))).map((n) => n.id);
  assert.ok(!ids("| 400 | ml | caldo de pollo (o agua) |").includes("aves-74"));
  assert.ok(!ids("| 400 | ml | chicken stock |").includes("aves-74"));
  assert.ok(ids("| 400 | ml | caldo de pollo |\n| 300 | g | muslos de pollo |").includes("aves-74"));
});
