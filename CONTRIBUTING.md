# Cómo aportar

Hay tres formas de ayudar, de más fácil a más trabajosa:

1. Cocinar una receta que ya está y confirmar (o corregir) sus números.
2. Mandar una receta nueva que hayas cocinado tú.
3. Mejorar el código: reglas del linter, la web, los exportadores.

Para las dos primeras no hace falta saber Git ni tener cuenta en ningún sitio: hay un formulario corto para cada una, en la web. La báscula ayuda, pero no es obligatoria. Quien sepa usar GitHub tiene también sus formularios de issue o puede ir directo al archivo; todas las vías valen igual.

## He cocinado una receta

Las recetas de partida están contrastadas con entre 3 y 5 recetas publicadas (las enlaza el campo `referencias`), pero nadie del proyecto las ha cocinado todavía con estas cantidades exactas. Las que tienen `cocinada_por: []` esperan su primer test.

Cocínala siguiendo las cantidades y los tiempos al pie de la letra (pesando, si puedes). Luego:

**Con el formulario (lo más fácil).** En la web, pulsa «La he cocinado» en la receta (o «Cocina una y cuéntanos cómo salió» en la portada). Se abre un formulario corto, sin registrarse, con la receta ya puesta: elige cómo salió con un clic y, si quieres, cuenta qué cambiarías y deja tu nombre para salir en la receta. Nosotros lo pasamos al archivo. Con cuenta de GitHub también está el formulario [La he cocinado](https://github.com/alex00010/quecocino/issues/new?template=la-he-cocinado.yml), que además pregunta con qué fuego o sartén la hiciste.

**Directamente en el archivo.** Abre la receta en GitHub, pulsa el lápiz y añade tu usuario: `cocinada_por: [tu-usuario]`. Pulsa «Commit changes…», luego «Propose changes» y «Create pull request», y marca en la descripción la casilla «Cocinada tal cual». Si solo has tocado esa línea, es la única que se pide.

Si algo no cuadró (sobró líquido, tardó 10 minutos más, le faltaba sal), dilo en el formulario con números, o cambia el número en el mismo PR y cuenta qué pasó y con qué fuego o sartén. En ese caso el PR ya cambia la receta y se piden las tres casillas de abajo.

## Receta nueva

Las recetas nuevas tienen que estar cocinadas por quien las manda, con las cantidades que escribe. Si no la has hecho, [pide la receta](https://github.com/alex00010/quecocino/issues/new?template=receta-buscada.yml) y que la cocine otra persona.

Antes de nada, cocínala y apunta cuánto pones de cada cosa (mejor pesado; si no, en cucharadas o piezas, y lo pasamos a gramos), los minutos de cada paso y los °C del horno o del aceite.

**Con el formulario (lo más fácil).** Pulsa «Escribir mi receta» en [la web](https://alex00010.github.io/quecocino/aportar.html): se abre un formulario corto, sin registrarse. Solo se piden el nombre, las raciones, los ingredientes y los pasos; lo demás es opcional, y si dejas un correo te preguntamos lo que falte. Con cuenta de GitHub también está [Mandar una receta](https://github.com/alex00010/quecocino/issues/new?template=receta-nueva.yml): marca las tres casillas del final y envíalo; si falta algo, te lo preguntamos en el mismo issue. En los dos casos la pasamos nosotros al formato del recetario.

**Directamente en el archivo** (si sabes usar GitHub):

1. Abre el [editor con la plantilla ya escrita](https://github.com/alex00010/quecocino/new/main?filename=recetas/es/nombre-de-tu-receta.md) (el enlace «Escribe la receta directamente en su formato» de la web la trae rellena). Si sale vacío, copia la [plantilla](plantilla/receta.md) y pégala.
2. Cambia `nombre-de-tu-receta` por el nombre del plato, en minúsculas, sin tildes y con guiones: `caldo-gallego.md`. Las recetas en inglés van en `recetas/en/`, con claves en inglés y `pcs` en lugar de `ud` (la plantilla inglesa sale con `npx quecocino nueva recetas/en/archivo.md`). Una traducción lleva el mismo nombre de archivo que la española y los mismos números: el linter compara raciones, tiempos, cantidades y °C con la española y da error si no coinciden.
3. Rellénala, crea el pull request y marca las tres casillas de la descripción: cocinada por ti, texto propio y CC0.
4. Si el linter encuentra algo, corrígelo en el mismo PR (pestaña «Files changed», lápiz sobre el archivo) hasta que salga en verde.

Si la contrastaste con otras recetas, puedes enlazarlas en `referencias`. No es obligatorio. La web enseña el título de cada artículo: lo guarda `recetas/fuentes.json`, que se actualiza con `npm run fuentes` desde `tools/`.

Los formularios sin cuenta son de Tally: sus direcciones van en `recetas/formularios.json` (`receta` y `cocinado`). Si se dejan vacías, la web manda a los formularios de GitHub.

Desde la terminal: `npx quecocino nueva recetas/es/caldo-gallego.md` crea el archivo y `npx quecocino lint recetas/es/caldo-gallego.md` lo comprueba antes de mandar nada.

## Qué hace la CI

- Pasa el linter por todas las recetas y deja los errores anotados en la línea correspondiente del PR.
- Comprueba que las recetas nuevas tengan al menos un usuario en `cocinada_por`.
- Mira las casillas de la descripción. Si solo cambias `cocinada_por`, pide la de «Cocinada tal cual»; si cambias algo más, las otras tres. Al editar la descripción se vuelve a lanzar sola.
- Si tocas `tools/`, pasa los tests.

Suele tardar menos de un minuto. Si es la primera vez que aportas con una cuenta nueva de GitHub, la CI no arranca hasta que el mantenedor apruebe la ejecución. Es una norma de GitHub y se aprueba en cuanto se ve.

## El formato

```markdown
---
titulo: Caldo gallego
raciones: 4
tiempo:
  preparacion: 20   # minutos
  coccion: 90
  reposo: 0
dificultad: 2          # 1 muy fácil, 2 fácil, 3 media, 4 difícil, 5 muy difícil
categoria: sopas y cremas   # ver la lista abajo
region: Galicia
pais: España
etiquetas: [cuchara, invierno]
autor: tu-usuario
cocinada_por: [tu-usuario]
---

Una o dos frases.

## Ingredientes

| Cantidad | Unidad | Ingrediente |
|---:|---|---|
| 200 | g | alubias blancas secas |
| 2 | ud | patatas medianas (unos 400 g en total) |
| =1 | ud | hueso de jamón |

## Utensilios

- Olla de 5 l

## Pasos

1. …
```

Dos trampas del bloque de datos: usa espacios, no tabuladores; y si el título lleva dos puntos, ponlo entre comillas (`titulo: "Caldo: el de Lugo"`).

Categorías (una por receta, según de qué es el plato, como los capítulos de un recetario de siempre): entrantes y tapas, ensaladas, sopas y cremas, arroces y pastas, legumbres, verduras, huevos, pescados y mariscos, carnes, panes y masas, salsas, postres y dulces, desayunos, bebidas, conservas. En inglés: starters and tapas, salads, soups, rice and pasta, legumes, vegetables, eggs, fish and seafood, meat, bread and dough, sauces, desserts and sweets, breakfast, drinks, preserves. Cuándo se come («plato principal», «guarnición», «tapa», «merienda») va en `etiquetas`; si lo pones como categoría, el linter te lo dice.

## Las reglas

| Regla | Bien | Mal |
|---|---|---|
| Unidades: solo `g`, `kg`, `ml`, `l` y `ud` | `15 \| ml \| aceite` | `1 \| cucharada \| aceite` |
| Lo que se cuenta va en `ud`, con el tamaño si importa | `2 \| ud \| dientes de ajo` | `2 \| ud \| sal` |
| Nada de cantidades vagas | `1 \| g \| sal` | «sal al gusto», «una pizca», «un chorrito», «un vaso» |
| Con `=` delante, lo que no cambia con las raciones: lo que no se come (aceite de freír, agua de cocer que se tira) y cosas como el laurel | `=500 \| ml \| aceite, para freír` | `=1,6 \| l \| agua` en una paella (esa agua se la bebe el arroz y tiene que escalar) |
| Pasos con calor o espera: minutos | «Sofríe la cebolla 12 min a fuego medio» | «Sofríe la cebolla hasta que esté» |
| Horno: °C | «Hornea 25 min a 180 °C» | «Hornea a horno fuerte» |
| Sistema métrico | `180 °C`, `250 ml` | `350 °F`, `1 cup`, `8 oz` |

El linter te sugiere la equivalencia: 1 cucharada = 15 ml (aceite ≈ 14 g, sal ≈ 18 g); 1 cucharadita = 5 ml (sal ≈ 6 g); una pizca ≈ 0,5 g; un chorrito ≈ 10 ml. Pero lo mejor es pesar.

Entre comillas, en el texto, se puede citar («nada de "al gusto"»); en la tabla, no. Las cantidades de cuatro cifras van sin punto: `1500`, no `1.500`.

## Lo legal, corto

- El texto tiene que ser tuyo, escrito desde cero. Puedes mirar otras recetas para comparar números (las cantidades son datos), pero no copies ni traduzcas sus frases.
- Sin fotos ajenas. De momento el recetario no lleva fotos.
- Al aportar, aceptas que tu receta se publique en dominio público ([CC0 1.0](recetas/LICENSE)). Tu usuario queda en `autor` y en el historial.
- Nada de marcas como ingrediente obligatorio: «harina de maíz precocida», no la marca. Puedes nombrarla como ejemplo.
- Si la receta lleva huevo crudo, pescado crudo o carne que tiene que llegar a cierta temperatura, dilo en las notas. La web añade avisos automáticos, pero lo que sabes tú cuenta más.

## Qué no se acepta

- Recetas nuevas que no hayas cocinado tú.
- Copias de otros sitios.
- PR que solo cambian una coma para salir en la lista de colaboradores. Las erratas de verdad sí, claro.

## Cómo se revisa

1. La CI tiene que salir en verde.
2. El mantenedor lee la receta: que se entienda, que los números sean razonables y que el texto sea propio. Intento responder en menos de 48 horas.
3. Se fusiona y sale en la web a los pocos minutos.

## Para quien mantiene el repo

Los formularios llegan como issues con la etiqueta `probada` («La he cocinado») o `receta nueva`. Hay que pasarlos a un pull request.

**«La he cocinado», tal cual y con la casilla marcada.** Pon la etiqueta `aprobada`: el workflow [`probada.yml`](.github/workflows/probada.yml) añade al autor del issue a `cocinada_por` de esa receta en una rama `probada/issue-N` y comenta en el issue con el enlace para abrir el PR de un clic (con «Closes #N» y la casilla ya puestos). No abre el PR él solo: así la CI corre normal y no hace falta dar a Actions permiso para crear PR. Si el formulario no dice «Tal cual», no marca la casilla o no encuentra la receta, lo dice en un comentario y no toca nada.

**A mano** (o si cambió algo):

1. Si salió tal cual, añade su usuario a `cocinada_por` (o `cooked_by`). Si propone cambios, valora los números y su cocina; si los aceptas, cámbialos y añádelo también.
2. En el commit, cita el issue y da crédito a quien lo ha aportado:

   ```text
   Tortilla de patatas: probada por @ana

   Closes #12
   Co-authored-by: ana <12345+ana@users.noreply.github.com>
   ```

   El número del correo es el id de su cuenta: `gh api users/ana --jq .id`.

**«Receta nueva».** Crea `recetas/es/<plato>.md` con `npx quecocino nueva`, pasa el formulario al formato (cantidades a la tabla, pasos numerados con sus minutos y °C), deja `autor` y `cocinada_por` con su usuario y pasa el linter. Si falta un dato, pregúntalo en el issue antes de inventarlo. El contenido es suyo: commit con «Closes #N» y su `Co-authored-by`. Las tres casillas del formulario equivalen a las del PR.

Las etiquetas `probada`, `receta nueva` y `aprobada` tienen que existir en el repo (GitHub no crea las de los formularios).

## Código

```sh
cd tools
npm install
npm test          # compila y pasa los tests
npm run lint      # el linter sobre ../recetas
npm run site      # genera la web en ../_site
```

- `tools/cli`: el paquete `quecocino` (lector, linter, escalado, exportadores y web).
- `tools/mcp`: el paquete `quecocino-mcp`.
- `tools/action`: la GitHub Action.

Las expresiones vagas, las medidas caseras y los verbos que exigen tiempo están en `tools/cli/src/vocabulario.ts`; las reglas, en `tools/cli/src/linter.ts`. Cada regla nueva lleva su test en `tools/cli/test/`.

## Conducta

Trata a la gente como en una cocina compartida. Los debates (¿con cebolla?) se resuelven con gramos, no con insultos. Más en [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
