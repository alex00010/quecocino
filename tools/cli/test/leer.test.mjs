import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { leerNumero, leerReceta, minutosEn, duracionesEn, temperaturasEn } from "../dist/index.js";
import { RAIZ } from "./recetas-de-prueba.mjs";

test("números: coma, fracciones y unicode; «1.500» no se adivina", () => {
  assert.equal(leerNumero("1,5"), 1.5);
  assert.equal(leerNumero("1/2"), 0.5);
  assert.equal(leerNumero("1 1/2"), 1.5);
  assert.equal(leerNumero("½"), 0.5);
  assert.equal(leerNumero("1½"), 1.5);
  assert.ok(Number.isNaN(leerNumero("unos 2")));
  assert.ok(Number.isNaN(leerNumero("1.500")));
});

test("minutos de un paso: sumas, rangos y frecuencias", () => {
  assert.equal(minutosEn("cuece 1 h y luego 15 min"), 75);
  assert.equal(minutosEn("hornea 25-30 min"), 30);
  assert.equal(minutosEn("confita 25 min removiendo cada 5 min"), 25);
  assert.equal(minutosEn("pica la cebolla"), undefined);
});

test("tiempos escritos con palabras", () => {
  assert.equal(minutosEn("Hierve la leche media hora."), 30);
  assert.equal(minutosEn("Cuece hora y media."), 90);
  assert.equal(minutosEn("1h30 a fuego lento"), 90);
  assert.equal(minutosEn("Simmer for half an hour."), 30);
});

test("cada duración por separado, sin momentos ni alternativas", () => {
  assert.deepEqual(duracionesEn("Hornea 35 min a 180 °C; no abras el horno los primeros 25 min.").duraciones, [35]);
  assert.deepEqual(duracionesEn("Hornea 14 min, cambia las bandejas a los 7 min y deja enfriar 30 min.").duraciones, [14, 30]);
  assert.deepEqual(duracionesEn("Refrigera 2 h (o 3 o 4 h si puedes).").duraciones, [120]);
  assert.deepEqual(duracionesEn("Deja el pan en remojo 8 h, mínimo 2 h.").duraciones, [480]);
  const ruta = "recetas/es/bizcocho-de-yogur.md";
  const bizcocho = leerReceta(readFileSync(join(RAIZ, ruta), "utf8"), ruta);
  for (const p of bizcocho.pasos) for (const d of p.duraciones ?? []) assert.ok(d <= 60, p.texto);
});

test("temperaturas: °C, grados y rangos; °F no cuenta como °C", () => {
  assert.deepEqual(temperaturasEn("Hornea a 180° 20 min"), [180]);
  assert.deepEqual(temperaturasEn("350 °F"), []);
  assert.deepEqual(temperaturasEn("aceite a fuego bajo (110-120 °C)"), [120]);
  assert.deepEqual(temperaturasEn("congela a -20 °C"), [-20]);
});
