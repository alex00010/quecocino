import { test } from "node:test";
import assert from "node:assert/strict";
import { claveCompra, escalar, escalarParentesis, listaCompra } from "../dist/index.js";
import { PASO, TABLA, leer, receta } from "./recetas-de-prueba.mjs";

const ing = (nombre, cantidad, unidad) => ({ nombre, cantidad, unidad, cantidadTexto: String(cantidad), fijo: false, linea: 1 });

test("escalar respeta los fijos, redondea los huevos y pasa a kg", () => {
  const r = leer(receta("| 3 | ud | huevos |\n| =15 | ml | aceite |\n| 250 | g | harina |"));
  const e = escalar(r, 3);
  assert.equal(e.ingredientes[0].cantidad, 4.5);
  assert.equal(e.ingredientes[1].cantidad, 15);
  assert.equal(e.ingredientes[2].cantidad, 375);
  const g = escalar(r, 8);
  assert.equal(g.ingredientes[2].unidad, "kg");
  assert.equal(g.ingredientes[2].cantidad, 1);
});

test("cantidades muy pequeñas no se redondean a 0", () => {
  const r = leer(receta("| 0,1 | g | azafrán |\n" + TABLA, PASO));
  assert.ok(escalar(r, 1).ingredientes[0].cantidad > 0);
});

test("escalar también cambia las cantidades entre paréntesis", () => {
  assert.equal(escalarParentesis(ing("aguacates Hass maduros (unos 3)", 900, "g"), 2), "aguacates Hass maduros (unos 6)");
  assert.equal(escalarParentesis(ing("harina (40 g para rebozar y 15 g para la salsa)", 55, "g"), 2), "harina (80 g para rebozar y 30 g para la salsa)");
  assert.equal(escalarParentesis(ing("zumo de lima (unas 5 a 7 limas)", 160, "ml"), 2), "zumo de lima (unas 10 a 14 limas)");
  assert.equal(escalarParentesis(ing("zumo de lima (1 lima)", 30, "ml"), 0.5), "zumo de lima (½ lima)");
  assert.equal(escalarParentesis(ing("zumo de lima (1 lima)", 30, "ml"), 2), "zumo de lima (2 limas)");
  assert.equal(escalarParentesis(ing("chile (1 ud grande)", 12, "g"), 2), "chile (2 ud grande)");
  assert.equal(escalarParentesis(ing("pan (1 limón)", 12, "g"), 3), "pan (3 limones)");
  assert.equal(escalarParentesis(ing("lime juice (1 lime)", 30, "ml"), 2, "en"), "lime juice (2 limes)");
  assert.equal(escalarParentesis(ing("muslos de pollo (unos 300 g en total)", 2, "ud"), 2), "muslos de pollo (unos 600 g en total)");
  assert.equal(escalarParentesis(ing("lime juice (about 5 to 7 limes)", 160, "ml"), 1.5, "en"), "lime juice (about 8 to 11 limes)");
});

test("lo que describe cada pieza, temperaturas y tallas no se escalan", () => {
  for (const [nombre, cantidad, unidad] of [
    ["huevos M (unos 50 g cada uno sin cáscara)", 3, "ud"],
    ["agua tibia (unos 35 °C)", 480, "ml"],
    ["harina (la 0000 argentina)", 100, "g"],
    ["fideos finos (n.º 0)", 100, "g"],
    ["cebolla mediana (150 g)", 1, "ud"],
    ["pulpo (congelado 5 días antes, 24 h en la nevera)", 1.8, "kg"],
  ]) {
    assert.equal(escalarParentesis(ing(nombre, cantidad, unidad), 2), nombre);
  }
});

test("si no se sabe si el peso es por pieza o del total, el paréntesis se quita", () => {
  assert.equal(escalarParentesis(ing("cebollas (300 g)", 2, "ud"), 2), "cebollas");
});

test("la receta escalada lleva los paréntesis escalados", () => {
  const r = leer(receta("| 900 | g | aguacates (unos 3) |\n" + TABLA, PASO));
  assert.equal(escalar(r, 4).ingredientes[0].nombre, "aguacates (unos 6)");
});

test("lista de la compra: suma por ingrediente, con sinónimos y plurales", () => {
  const a = leer(receta("| 2 | ud | huevos |\n| 500 | g | harina de trigo |\n| 100 | g | azúcar blanco |"), "recetas/es/a.md");
  const b = leer(receta("| 1 | ud | Huevos (camperos) |\n| 0,7 | kg | harina de trigo, tamizada |\n| 50 | g | azúcar |"), "recetas/es/b.md");
  const l = listaCompra([{ receta: a }, { receta: b }]);
  const harina = l.find((x) => x.nombre.toLowerCase() === "harina de trigo");
  assert.equal(harina.cantidad, 1.2);
  assert.equal(harina.unidad, "kg");
  assert.equal(l.find((x) => x.nombre.toLowerCase() === "huevos").cantidad, 3);
  const azucar = l.filter((x) => /az[uú]car/i.test(x.nombre));
  assert.equal(azucar.length, 1);
  assert.equal(azucar[0].nombre, "azúcar");
  assert.equal(azucar[0].cantidad, 150);
});

test("lista de la compra: lo que se cuenta se redondea hacia arriba", () => {
  const r = leer(receta("| 3 | ud | huevos L |\n| 1 | ud | cebolla |\n| 15 | ml | aceite |"));
  const l = listaCompra([{ receta: r, raciones: 3 }]);
  assert.equal(l.find((x) => x.nombre === "huevos L").cantidad, 5);
  assert.equal(l.find((x) => x.nombre === "cebolla").cantidad, 2);
});

test("el agua del grifo no va a la lista de la compra", () => {
  const r = leer(receta("| 1,5 | l | agua fría |\n" + TABLA, PASO));
  assert.ok(!listaCompra([{ receta: r }]).some((l) => /agua/i.test(l.nombre)));
});

test("claves de la compra: plural, tildes y nombres alternativos", () => {
  assert.equal(claveCompra("Tomates pera"), claveCompra("tomate pera"));
  assert.equal(claveCompra("limones"), claveCompra("limón"));
  assert.equal(claveCompra("sal fina"), claveCompra("sal"));
  assert.equal(claveCompra("AOVE"), claveCompra("aceite de oliva virgen extra"));
  assert.notEqual(claveCompra("harina de maíz"), claveCompra("harina"));
});
