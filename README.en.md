<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/marca-oscura.png">
    <img src=".github/marca.png" alt="¿Qué cocino?" width="420">
  </picture>
</p>

<p align="center"><b>¿Qué cocino?</b> («What shall I cook?») A cookbook where "to taste" fails CI.</p>

<p align="center">
  <a href="https://github.com/alex00010/quecocino/actions/workflows/ci.yml"><img src="https://github.com/alex00010/quecocino/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/quecocino"><img src="https://img.shields.io/npm/v/quecocino?color=c2410c" alt="npm"></a>
  <a href="#licence"><img src="https://img.shields.io/badge/recipes-CC0-c2410c" alt="Recipes CC0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-555" alt="Code MIT"></a>
</p>

<p align="center">
  <a href="https://alex00010.github.io/quecocino/en/">Browse the recipes</a> ·
  <a href="https://alex00010.github.io/quecocino/en/contribute.html">Contribute</a> ·
  <a href="README.md">Español</a>
</p>

<p align="center">⭐ If you liked it, a star really helps.</p>

```console
$ npx quecocino lint recetas/en/lentils.md

recetas/en/lentils.md
   22  error  “1 splash” → ≈ 10 ml; measure it with a tablespoon (15 ml). [unidad]
   23  error  “1 cup” → ≈ 240 ml; cups run 240-250 ml, and a cup of flour weighs about 125 g. [unidad]
   32  error  “simmer” with no time: add the minutes (“8 min”). The cue (“until golden”) is a bonus. [tiempo]
   33  error  “to taste” → weigh what you use: “salt: 4 g”. [sin-al-gusto]

✗ 1 recipe · 4 errors · 0 warnings
```

An open cookbook of Spanish and Latin American recipes in Markdown. Every ingredient is in grams, millilitres or pieces (`g`, `ml`, `pcs`), every step has its minutes and every oven its degrees. A linter checks each pull request, so "a pinch of salt" turns CI (the automatic check GitHub runs on every contribution) red and tells you how many grams a pinch is.

All 41 recipes are in Spanish and in English, with exactly the same numbers (the linter checks that every English recipe keeps the quantities, times and temperatures of its Spanish original). Good places to start: [tortilla de patatas](recetas/en/tortilla-de-patatas.md), [gazpacho](recetas/en/gazpacho-andaluz.md), [paella valenciana](recetas/en/paella-valenciana.md), [croquetas](recetas/en/croquetas-de-jamon.md), [patatas bravas](recetas/en/patatas-bravas.md), [guacamole](recetas/en/guacamole.md), [arepas](recetas/en/arepas-venezolanas.md) and [ceviche](recetas/en/ceviche-peruano.md).

## Every recipe is waiting for its first test

Each recipe has a `cooked_by` field listing who cooked it with those exact amounts. Right now it is empty everywhere. The starting recipes were cross-checked against 3 to 5 published versions each (linked in `references`), but nobody on the project has cooked them with these numbers yet. Cook one and tell us how it went: every recipe on the website has an “I cooked it” button that opens a short form with no sign-up. One click says how it went; if you like, add what you would change and your name. Once we check it, your name goes into `cooked_by`. If you know GitHub, you can also use the [GitHub form](https://github.com/alex00010/quecocino/issues/new?template=la-he-cocinado.yml) or add yourself with the pencil button and open a PR; if a number is off, fix it in the same PR and say why.

New recipes must be cooked by whoever sends them. The easy way is “Write my recipe” on the [contribute page](https://alex00010.github.io/quecocino/en/contribute.html): a short form with no sign-up that only asks for the dish, servings, ingredients and steps (a scale is best, but “2 tablespoons” is fine; we convert it to grams). On GitHub there is also the [Send a recipe](https://github.com/alex00010/quecocino/issues/new?template=receta-nueva.yml) form, labelled in English and Spanish; we turn it into the recipe file and ask you there if something is missing. Or write the file yourself: English recipes and translations go in `recetas/en/` with the same template ([CONTRIBUTING.md](CONTRIBUTING.md) is in Spanish, but the linter speaks English). If your GitHub account is new and this is your first PR here, CI waits until the maintainer approves the run.

## For developers

The linter works on any Markdown cookbook, with English keys (`title`, `servings`, `cooked_by`…), headings (`## Ingredients`, `## Steps`) and `pcs` for things you count:

```sh
npx quecocino lint recipes/
npx quecocino fix recipes/   # units and °F; anything doubtful is only suggested
```

```yaml
- uses: actions/checkout@v7
- uses: alex00010/quecocino/tools/action@v1
  with:
    rutas: recipes
```

Data: [`recetas.json`](https://alex00010.github.io/quecocino/recetas.json), plus `.json`, [Cooklang](https://cooklang.org) `.cook` and [schema.org/Recipe](https://schema.org/Recipe) JSON-LD for every recipe (Mealie and Tandoor import it by URL). There is also an MCP server, `npx -y quecocino-mcp`, that searches by ingredient, scales and builds a shopping list.

## Licence

Recipes: public domain ([CC0 1.0](recetas/LICENSE)). Code: [MIT](LICENSE).
