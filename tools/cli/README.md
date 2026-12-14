# quecocino

A linter for Markdown recipes where "to taste" fails CI. It wants grams, millilitres, minutes and °C, and it reads recipes in Spanish or English.

*En español: el linter del recetario [quecocino](https://github.com/alex00010/quecocino). Los mensajes salen en el idioma de cada receta.*

```sh
npx quecocino lint recetas/
```

```
recetas/lentejas.md
   17  error  «1 chorrito» → ≈ 10 ml; mídelo con una cuchara sopera (15 ml). [unidad]
   18  error  Las piezas se cuentan con «ud»: «2 | ud | dientes de ajo». [unidad]
   19  error  «al gusto» → pesa lo que echas tú: «sal: 4 g». [sin-al-gusto]
   27  error  «cuece» sin tiempo: añade los minutos («8 min»). La señal («hasta que dore») va de propina. [tiempo]

✗ 1 receta · 4 errores · 0 avisos
```

`quecocino fix` applies the changes that have only one right answer and leaves the rest to you:

```
recetas/lentejas.md
   16  cambiado  | 300 | g | lentejas pardinas |  (unidad «g»)
   17  revisa  | 1 | chorrito | aceite de oliva |  →  | 10 | ml | aceite de oliva |  (un chorrito ronda los 10 ml)
   18  cambiado  | 2 | ud | dientes de ajo |  (las piezas se cuentan con «ud»)
```

## Recipe format

Markdown with YAML front matter and a three-column ingredient table. Spanish keys:

```markdown
---
titulo: Tortilla de patatas
raciones: 4
tiempo: { preparacion: 15, coccion: 35, reposo: 10 }
dificultad: 3
categoria: huevos
autor: your-github-user
cocinada_por: []
---

## Ingredientes

| Cantidad | Unidad | Ingrediente |
|---:|---|---|
| 750 | g | patatas |
| 6 | ud | huevos L |
| =250 | ml | aceite de oliva, para confitar |

## Pasos

1. Confita la patata 25 min a fuego medio-bajo (120 °C).
```

English works the same with `title`, `servings`, `time: { prep, cook, rest }`, `difficulty`, `category`, `author`, `cooked_by` and `## Ingredients`, `## Equipment`, `## Steps`, `## Notes`. Units are `g`, `kg`, `ml`, `l` and a count unit: `ud` in Spanish, `pcs` in English (both are accepted everywhere). A `=` before the quantity keeps it fixed when scaling.

The language comes from the keys and headings, so the folder layout is up to you. An `idioma: en` (or `lang: en`) key overrides it.

## What it checks

| Rule | Catches |
|---|---|
| `sin-al-gusto` | "al gusto", "to taste", "a pinch", "un chorrito", "some", "unas hojas", tablespoons… with the metric equivalent when there is one |
| `unidad`, `cantidad` | cups, spoons and cloves in the unit column, missing units, `1.500` (thousand or one and a half?) |
| `tiempo`, `horno`, `fritura` | a step that boils, bakes or rests without minutes, an oven without °C, frying without a temperature |
| `unidades-imperiales` | °F, oz, lb, inches, with the conversion (`350 °F` → 175 °C) |
| `dieta` | a recipe tagged vegetarian or vegan with ham, chicken stock, butter or honey (plant milks and the like are fine) |
| `cantidad-desmesurada` | warning when one ingredient goes over 1.5 kg per serving, or salt over 25 g |
| `traduccion` | an English recipe whose servings, times, difficulty, table rows (`ud` = `pcs`, 1 kg = 1000 g) or the minutes, °C and grams of its steps, intro and notes differ from the Spanish recipe with the same file name in the sibling `es/` folder |
| `tiempo-total`, `ingrediente-sin-usar`, `utensilios` | warnings for steps that don't add up, unused ingredients, no equipment list |

## Commands

Every command and option has a Spanish and an English name.

| Command | |
|---|---|
| `lint [paths]` | Check recipes (default `./recetas`). `--strict` requires `cooked_by`; `--lenient` turns spoons into warnings; `--format text\|json\|github`; `--warnings-as-errors`. |
| `fix [paths]` | Normalise units (`gr` → `g`, `ML` → `ml`, `cl` → `ml`), split `200g`, convert °F and exact measures; propose the rest. `--dry-run` writes nothing. |
| `scale <recipe> <servings>` | Scale quantities, including the ones in brackets: `aguacates (unos 3)` ×2 → `(unos 6)`. |
| `shop <recipe[:servings]>…` | Combined shopping list. Counted items round up (4½ eggs → 5). |
| `export <recipe> --to jsonld\|cooklang\|json` | schema.org/Recipe JSON-LD, [Cooklang](https://cooklang.org) or plain JSON. |
| `web [paths] --output _site` | Static site with search, allergen filters, a live scaler and JSON-LD on every page. |
| `new <file.md> [--en]` | New recipe from the template. |
| `index <README.md>` | Refresh the recipe table between `<!-- recetas:inicio -->` and `<!-- recetas:fin -->`. |

## GitHub Action

```yaml
- uses: actions/checkout@v7
- uses: alex00010/quecocino/tools/action@v1
  with:
    rutas: recetas
    version: "0.1"
```

Errors show up as annotations on the pull request, plus a summary in the job. Two versions are involved: `@v1` is the action itself, and `version` is the linter it runs from npm. `version` is an npm range, so `"0.1"` takes the latest 0.1.x; write `"0.1.3"` to pin one release, or `"latest"` to follow every one. Other inputs: `estricto`, `permisivo`, `avisos-como-errores` (`"true"` or `"false"`).

## Library

```js
import { leerReceta, lint, arreglar, escalar, aJsonLd, aCooklang } from "quecocino";

const receta = leerReceta(markdown, "recetas/es/tortilla.md");
const problemas = lint(receta); // [{ regla, gravedad: "error" | "aviso", linea, mensaje }]
```

Node 20 or later. One runtime dependency (`yaml`). MIT licence; the recipes in the ¿Qué cocino? cookbook are CC0.
