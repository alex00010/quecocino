# quecocino-mcp

MCP server for the [¿Qué cocino?](https://github.com/alex00010/quecocino) cookbook: recipes from Spain and Latin America with exact amounts (grams, millilitres, minutes, °C). Your assistant can search by ingredient, suggest what to cook with what you have, scale servings, add up a shopping list and check a recipe you are writing.

*En español: servidor MCP del recetario ¿Qué cocino?. Las herramientas y las recetas están en español; algunas recetas también en inglés.*

```json
{
  "mcpServers": {
    "quecocino": { "command": "npx", "args": ["-y", "quecocino-mcp"] }
  }
}
```

On Windows some clients need `"command": "cmd", "args": ["/c", "npx", "-y", "quecocino-mcp"]`.

## Tools

| Tool | What it does |
|---|---|
| `buscar_recetas` | Search by text, ingredients it must or must not have, allergens to avoid (the EU 14), max minutes, vegetarian or vegan, category, country, language. |
| `receta` | A full recipe in Markdown, scaled to any number of servings. Fixed amounts stay fixed. |
| `que_cocino` | Ranks recipes by how little you are missing from your pantry. Salt, water, oil, sugar and pepper are assumed. |
| `lista_compra` | Adds up several recipes, each with its servings, into one shopping list. |
| `menu` | An N-day menu with varied dishes and its shopping list. |
| `revisar_receta` | Runs the quecocino linter on a Markdown recipe: problems, automatic fixes (units, °F) and suggestions to check (a pinch → 1 g). |

Resources: `receta://{slug}`.

The recipes ship inside the package, so it works offline. For the latest published data: `npx -y quecocino-mcp --datos https://alex00010.github.io/quecocino/recetas.json` (or set `QUECOCINO_DATOS`).

Allergens are detected by keyword: a hint, not legal labelling. MIT licence; recipes CC0.
