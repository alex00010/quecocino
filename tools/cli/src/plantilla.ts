/** Plantilla de receta nueva. `plantilla/receta.md` en la raíz del repo es una copia exacta (lo comprueba un test). */
export const PLANTILLA_ES = `---
titulo: Nombre de la receta
raciones: 4
tiempo:
  preparacion: 15   # minutos
  coccion: 30       # minutos
  reposo: 0         # minutos
dificultad: 2       # 1 muy fácil, 2 fácil, 3 media, 4 difícil, 5 muy difícil
categoria: legumbres   # una de: entrantes y tapas, ensaladas, sopas y cremas, arroces y pastas, legumbres, verduras, huevos, pescados y mariscos, carnes, panes y masas, salsas, postres y dulces, desayunos, bebidas, conservas
region: Tu región
pais: España
etiquetas: [vegetariana, plato principal]
autor: tu-usuario-de-github
cocinada_por: [tu-usuario-de-github]   # quién la ha cocinado con estas cantidades exactas
---

Una o dos frases secas: qué es, de dónde es y el punto clave de tu versión. Sin historias ni eslóganes.

## Ingredientes

| Cantidad | Unidad | Ingrediente |
|---:|---|---|
| 500 | g | ingrediente pesado |
| 100 | ml | ingrediente medido |
| 2 | ud | ingrediente que se cuenta (huevos, dientes de ajo…) |
| 4 | g | sal |
| =1 | ud | algo que no cambia con las raciones (pon = delante) |

## Utensilios

- Sartén de 24 cm

## Pasos

1. Cada paso con fuego o espera dice los minutos: «Sofríe la cebolla 10 min a fuego medio».
2. El horno, con °C: «Hornea 25 min a 180 °C, arriba y abajo».
3. Si hay una señal, dila también: «hasta que esté dorada (8 min)».

## Notas

Variantes, trucos y cómo se conserva. Nada de «al gusto»: si alguien quiere más sal, que lo diga en gramos.
`;

export const PLANTILLA_EN = `---
title: Recipe name
servings: 4
time:
  prep: 15     # minutes
  cook: 30     # minutes
  rest: 0      # minutes
difficulty: 2  # 1 very easy, 2 easy, 3 medium, 4 hard, 5 very hard
category: legumes   # one of: starters and tapas, salads, soups, rice and pasta, legumes, vegetables, eggs, fish and seafood, meat, bread and dough, sauces, desserts and sweets, breakfast, drinks, preserves
region: Your region
country: United Kingdom
tags: [vegetarian, main course]
author: your-github-username
cooked_by: [your-github-username]   # who cooked it with these exact amounts
---

One or two sentences: what it is and what's special about your version.

## Ingredients

| Quantity | Unit | Ingredient |
|---:|---|---|
| 500 | g | something weighed |
| 100 | ml | something measured |
| 2 | pcs | something counted (eggs, garlic cloves…) |
| 4 | g | salt |
| =1 | pcs | something that doesn't scale with servings (put = in front) |

## Equipment

- 24 cm frying pan

## Steps

1. Every step with heat or waiting says the minutes: “Fry the onion for 10 min over medium heat”.
2. Oven steps say °C: “Bake for 25 min at 180 °C”.
3. If there's a cue, say it too: “until golden (8 min)”.

## Notes

Variations, tips and storage. No "to taste": if someone wants more salt, they say it in grams.
`;
