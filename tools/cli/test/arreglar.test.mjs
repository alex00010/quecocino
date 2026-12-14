import { test } from "node:test";
import assert from "node:assert/strict";
import { arreglar, lint, leerReceta } from "../dist/index.js";
import { PASO, PASO_EN, TABLA_EN, receta, recetaEn } from "./recetas-de-prueba.mjs";

const ES = "recetas/es/prueba.md";
const EN = "recetas/en/test.md";
const tablaDe = (texto) => texto.split("\n").filter((l) => /^\| [^C-]/.test(l) && !/^\|\s*Quantity/.test(l));

test("unidades escritas de otra forma pasan a la canónica", () => {
  const a = arreglar(receta("| 2 | Uds. | huevos |\n| 15 | ML | aceite |\n| 2 | gr. | sal |\n| 1 | Kg | harina |"), ES);
  assert.deepEqual(tablaDe(a.texto), ["| 2 | ud | huevos |", "| 15 | ml | aceite |", "| 2 | g | sal |", "| 1 | kg | harina |"]);
  assert.equal(a.cambios.length, 4);
  assert.equal(a.sugerencias.length, 0);
});

test("en inglés, la unidad de recuento queda en pcs", () => {
  const a = arreglar(recetaEn("| 2 | pieces | eggs |\n| 15 | ml | oil |\n| 1 | g | salt |\n| 3 | cloves | garlic |"), EN);
  assert.deepEqual(tablaDe(a.texto).slice(0, 4), ["| 2 | pcs | eggs |", "| 15 | ml | oil |", "| 1 | g | salt |", "| 3 | pcs | garlic cloves |"]);
  // «ud» se acepta y no se toca.
  assert.equal(arreglar(recetaEn(TABLA_EN.replace("pcs", "ud")), EN).cambios.length, 0);
});

test("número y unidad en la misma celda se separan", () => {
  const a = arreglar(receta("| 200g |  | harina |\n| 1,5 kg |  | patatas |"), ES);
  assert.deepEqual(tablaDe(a.texto), ["| 200 | g | harina |", "| 1,5 | kg | patatas |"]);
});

test("conversiones exactas: cl, dl, mg, libras y cucharadas de líquidos", () => {
  const a = arreglar(receta("| 5 | cl | vino |\n| 2 | dl | leche |\n| 500 | mg | azafrán |\n| 2 | cucharadas | aceite de oliva |"), ES);
  assert.deepEqual(tablaDe(a.texto), ["| 50 | ml | vino |", "| 200 | ml | leche |", "| 0,5 | g | azafrán |", "| 30 | ml | aceite de oliva |"]);
  const b = arreglar(recetaEn("| 1 | lb | potatoes |\n| 2 | tbsp | olive oil |"), EN);
  assert.deepEqual(tablaDe(b.texto), ["| 455 | g | potatoes |", "| 30 | ml | olive oil |"]);
});

test("lo que depende del ingrediente se propone, no se aplica", () => {
  const original = receta("| 1 | pizca | sal |\n| 1 | cucharada | azúcar |\n| 1 | taza | harina |\n| 1.500 | g | patatas |\n|  |  | una pizca de pimienta |");
  const a = arreglar(original, ES);
  assert.equal(a.texto, original);
  assert.equal(a.cambios.length, 0);
  const propuestas = a.sugerencias.map((s) => s.despues);
  assert.deepEqual(propuestas, ["| 1 | g | sal |", "| 12 | g | azúcar |", "| 125 | g | harina |", "| 1500 | g | patatas |", "| 1 | g | pimienta |"]);
  assert.ok(a.sugerencias.every((s) => s.nota));
});

test("las onzas de un líquido se proponen (pueden ser onzas líquidas)", () => {
  const a = arreglar(recetaEn("| 8 | oz | milk |\n| 4 | oz | cheese |"), EN);
  assert.deepEqual(tablaDe(a.texto), ["| 8 | oz | milk |", "| 113 | g | cheese |"]);
  assert.equal(a.sugerencias.length, 1);
});

test("°F en los pasos pasa a °C y la receta queda sin errores", () => {
  const a = arreglar(recetaEn(TABLA_EN, "1. Bake the eggs with the oil and salt for 10 min at 350 °F."), EN);
  assert.match(a.texto, /at 175 °C\./);
  assert.deepEqual(lint(leerReceta(a.texto, EN)).filter((p) => p.gravedad === "error"), []);
});

test("una receta limpia no cambia, y se respetan los finales de línea", () => {
  const limpia = receta().replace(/\n/g, "\r\n");
  const a = arreglar(limpia, ES);
  assert.equal(a.texto, limpia);
  assert.equal(a.cambios.length + a.sugerencias.length, 0);
  const sucia = arreglar(receta("| 2 | uds | huevos |", PASO).replace(/\n/g, "\r\n"), ES);
  assert.ok(sucia.texto.includes("| 2 | ud | huevos |\r\n"));
  void PASO_EN;
});
