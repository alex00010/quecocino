<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/marca-oscura.png">
    <img src=".github/marca.png" alt="¿Qué cocino?" width="420">
  </picture>
</p>

<p align="center"><b>¿Qué cocino?</b> Recetas donde «al gusto» rompe la CI.</p>

<p align="center">
  <a href="https://github.com/alex00010/quecocino/actions/workflows/ci.yml"><img src="https://github.com/alex00010/quecocino/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/quecocino"><img src="https://img.shields.io/npm/v/quecocino?color=c2410c" alt="npm"></a>
  <a href="#licencia"><img src="https://img.shields.io/badge/recetas-CC0-c2410c" alt="Recetas CC0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/c%C3%B3digo-MIT-555" alt="Código MIT"></a>
</p>

<p align="center">
  <a href="https://alex00010.github.io/quecocino/">Ver las recetas</a> ·
  <a href="https://alex00010.github.io/quecocino/aportar.html">Añadir una</a> ·
  <a href="README.en.md">English</a>
</p>

<p align="center">⭐ Si te ha gustado, una estrella ayuda mucho.</p>

```console
$ npx quecocino lint recetas/es/lentejas.md

recetas/es/lentejas.md
   25  error  «2 cucharadas» → 30 ml; si es sólido, pésalo (azúcar ≈ 12 g, harina ≈ 8 g, sal ≈ 18 g por cucharada). [unidad]
   26  error  «vaso» no es una unidad: según el vaso, de 150 a 250 ml: mídelo o pésalo. [unidad]
   35  error  «cuece» sin tiempo: añade los minutos («8 min»). La señal («hasta que dore») va de propina. [tiempo]
   36  error  «al gusto» → pesa lo que echas tú: «sal: 4 g». [sin-al-gusto]

✗ 1 receta · 4 errores · 0 avisos

$ npx quecocino arregla recetas/es/lentejas.md

recetas/es/lentejas.md
   25  cambiado  | 30 | ml | aceite de oliva |  (2 cucharadas = 30 ml)

1 cambio hecho · 0 propuestas para revisar a mano
```

`arregla` cambia lo que tiene una sola respuesta. El vaso, los minutos y la sal dependen de tu cocina: eso lo pones tú, con la báscula.

## Qué es esto

Un recetario abierto, en español, escrito en Markdown. Cada ingrediente va en gramos, mililitros o unidades, cada paso lleva sus minutos y cada horno sus grados. Un linter lo comprueba en cada pull request: si alguien escribe «una pizca», la CI (la revisión automática que GitHub pasa a cada aportación) se pone roja y le dice cuánto es una pizca.

Hay 41 recetas de España y Latinoamérica, todas también en inglés y con los mismos números. La web tiene buscador, filtros por alérgenos y tiempo, escalador de raciones, lista de la compra y un modo cocina que no deja que se apague la pantalla.

## Por qué

Las recetas de casa dicen «un chorrito», «un vaso», «hasta que esté hecho». Quien las escribió sabe cuánto es. Quien las lee, no: un vaso puede ser 150 ml o 250 ml. Si llevas 4 g de sal, aquí se escribe «4 g». Si la cebolla se pocha 12 minutos, se escribe «12 min».

## 41 recetas esperan su primer test

Cada receta tiene un campo `cocinada_por` con quien la ha hecho con esas cantidades exactas, y ahora mismo está vacío en todas. Las recetas de partida están contrastadas con entre 3 y 5 recetas publicadas (las enlaza el campo `referencias`), pero nadie del proyecto las ha cocinado todavía con estos números.

Así que la aportación más fácil es esta: cocina una y cuéntalo. En la web, cada receta tiene un botón «La he cocinado» que abre un formulario corto, sin registrarse: basta con elegir cómo salió con un clic; si quieres, cuentas qué cambiarías y dejas tu nombre. Cuando lo revisamos, tu nombre pasa a `cocinada_por`. Si sabes usar GitHub, también puedes usar el [formulario de GitHub](https://github.com/alex00010/quecocino/issues/new?template=la-he-cocinado.yml) o añadirte tú con el lápiz y abrir el PR. Las [instrucciones](CONTRIBUTING.md#he-cocinado-una-receta) cuentan todas las vías.

## Mandar una receta sin saber Git

1. Cocínala y apunta cuánto pones de cada cosa y los minutos de cada paso. Mejor con báscula; si no, vale «2 cucharadas» o «1 cebolla mediana».
2. Pulsa [Escribir mi receta](https://alex00010.github.io/quecocino/aportar.html): se abre un formulario corto, sin registrarse, con un ejemplo en cada casilla. Solo se piden el nombre, las raciones, los ingredientes y los pasos.
3. Envíalo. La pasamos al formato del recetario (y a gramos) y, si nos dejas un correo, te preguntamos lo que falte. Si prefieres GitHub, está el formulario [Mandar una receta](https://github.com/alex00010/quecocino/issues/new?template=receta-nueva.yml).

Si prefieres escribir el archivo tú, con la [plantilla](plantilla/receta.md) y un pull request, el linter te contesta en menos de un minuto, línea por línea. Si tu cuenta de GitHub es nueva y es tu primer PR aquí, la CI espera a que el mantenedor la apruebe (es una norma de GitHub). Todo lo demás está en [CONTRIBUTING.md](CONTRIBUTING.md).

## Algunas recetas

- [Tortilla de patatas](recetas/es/tortilla-de-patatas.md), con cebolla (y sin ella en las notas)
- [Paella valenciana](recetas/es/paella-valenciana.md)
- [Gazpacho andaluz](recetas/es/gazpacho-andaluz.md)
- [Croquetas de jamón](recetas/es/croquetas-de-jamon.md)
- [Fabada asturiana](recetas/es/fabada-asturiana.md)
- [Pulpo a la gallega](recetas/es/pulpo-a-la-gallega.md)
- [Crema catalana](recetas/es/crema-catalana.md)
- [Chilaquiles verdes](recetas/es/chilaquiles-verdes.md) (México)
- [Ceviche peruano](recetas/es/ceviche-peruano.md) (Perú)
- [Arepas venezolanas](recetas/es/arepas-venezolanas.md) (Venezuela)
- [Alfajores de maicena](recetas/es/alfajores-de-maicena.md) (Argentina)
- [Gallo pinto](recetas/es/gallo-pinto.md) (Costa Rica)

El resto, con buscador, en [la web](https://alex00010.github.io/quecocino/). Las que faltan y nos gustaría tener están en [recetas buscadas](recetas/buscadas.md).

## Para programadores

El linter sirve para cualquier recetario en Markdown, no solo para este:

```sh
npx quecocino lint recetas/
npx quecocino arregla recetas/     # unidades y °F; lo dudoso solo lo propone
npx quecocino escala recetas/es/gazpacho-andaluz.md 10
npx quecocino compra recetas/es/paella-valenciana.md:6 recetas/es/flan-de-huevo.md:6
npx quecocino exporta recetas/es/pisto-manchego.md --a cooklang   # o jsonld, json
npx quecocino web recetas --salida _site
```

En tu propio repositorio, con GitHub Actions (anota los errores en el PR):

```yaml
- uses: actions/checkout@v7
- uses: alex00010/quecocino/tools/action@v1
  with:
    rutas: recetas
```

Los datos están en [`recetas.json`](https://alex00010.github.io/quecocino/recetas.json), y cada receta también en `.json`, en `.cook` ([Cooklang](https://cooklang.org)) y como JSON-LD de [schema.org/Recipe](https://schema.org/Recipe) dentro de su página, así que Mealie o Tandoor la importan con la URL. Como extra, hay un servidor MCP (`npx -y quecocino-mcp`) que busca por ingredientes, escala y suma la lista de la compra con los mismos números.

El código está en [`tools/`](tools/): TypeScript, la CLI con una sola dependencia y tests con `node:test`. Si en tu tierra se dice «un chin» o «una chispa» y el linter no lo pilla, añádelo a [`vocabulario.ts`](tools/cli/src/vocabulario.ts).

## Obras derivadas

¿Has hecho algo con estas recetas, como una app, un bot o un libro para imprimir? Abre un issue o un PR y lo enlazamos aquí.

## Licencia

Las recetas son de dominio público ([CC0 1.0](recetas/LICENSE)): úsalas para lo que quieras. El código es [MIT](LICENSE).

Los alérgenos y los avisos de seguridad alimentaria se detectan por palabras clave. Ayudan, pero no son un etiquetado legal.
