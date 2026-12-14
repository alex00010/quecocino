// Recetas mínimas para los tests: una en español y otra en inglés, con tabla y pasos a medida.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leerReceta, lint } from "../dist/index.js";

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

export const TABLA = "| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 1 | g | sal |";
export const PASO = "1. Fríe los huevos 3 min a fuego medio con el aceite y la sal.";

export const receta = (tabla = TABLA, pasos = PASO, { fm = "", descripcion = "Descripción.", notas = "" } = {}) => `---
titulo: Prueba
raciones: 2
tiempo: { preparacion: 5, coccion: 20 }
dificultad: 1
categoria: huevos
autor: alguien
cocinada_por: [alguien]
${fm}---

${descripcion}

## Ingredientes

| Cantidad | Unidad | Ingrediente |
|---:|---|---|
${tabla}

## Utensilios

- Sartén de 20 cm

## Pasos

${pasos}
${notas ? `\n## Notas\n\n${notas}\n` : ""}`;

export const TABLA_EN = "| 2 | pcs | eggs |\n| 15 | ml | oil |\n| 1 | g | salt |";
export const PASO_EN = "1. Fry the eggs in the oil with the salt for 3 min over medium heat.";

export const recetaEn = (tabla = TABLA_EN, pasos = PASO_EN, { fm = "", notas = "" } = {}) => `---
title: Test
servings: 2
time: { prep: 5, cook: 10 }
difficulty: 1
category: eggs
author: someone
${fm}---

## Ingredients

| Quantity | Unit | Ingredient |
|---|---|---|
${tabla}

## Equipment

- 20 cm pan

## Steps

${pasos}
${notas ? `\n## Notes\n\n${notas}\n` : ""}`;

export const leer = (texto, ruta = "recetas/es/prueba.md") => leerReceta(texto, ruta);
export const problemas = (texto, ruta = "recetas/es/prueba.md", op) => lint(leerReceta(texto, ruta), op);
export const reglas = (texto, ruta, op) => problemas(texto, ruta, op).map((p) => p.regla);
/** Reglas sin el aviso de ingrediente sin usar, que en recetas de prueba casi siempre salta. */
export const reglasLimpias = (texto, ruta, op) => reglas(texto, ruta, op).filter((r) => r !== "ingrediente-sin-usar");
