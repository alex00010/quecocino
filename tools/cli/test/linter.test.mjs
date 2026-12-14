import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { lint, lintColeccion, leerRecetas, PLANTILLA_ES, PLANTILLA_EN } from "../dist/index.js";
import { PASO, PASO_EN, RAIZ, TABLA, TABLA_EN, leer, problemas, receta, recetaEn, reglas, reglasLimpias } from "./recetas-de-prueba.mjs";

const EN = "recetas/en/test.md";

test("una receta correcta no tiene problemas", () => {
  assert.deepEqual(problemas(receta()), []);
  assert.deepEqual(problemas(recetaEn(), EN), []);
});

test("todas las recetas del repo pasan el linter sin errores", () => {
  const recetas = leerRecetas([join(RAIZ, "recetas")], RAIZ);
  assert.ok(recetas.length >= 1);
  for (const r of recetas) assert.deepEqual(lint(r).filter((p) => p.gravedad === "error"), [], r.ruta);
});

test("las plantillas solo fallan por sus textos de ejemplo", () => {
  for (const [p, ruta] of [[PLANTILLA_ES, "recetas/es/x.md"], [PLANTILLA_EN, "recetas/en/x.md"]]) {
    const errores = lint(leer(p, ruta), { estricto: true }).filter((x) => x.gravedad === "error");
    assert.ok(errores.length >= 1);
    assert.deepEqual([...new Set(errores.map((e) => e.regla))], ["plantilla"]);
  }
});

test("el nombre de archivo de la plantilla tampoco pasa", () => {
  assert.ok(reglas(receta(), "recetas/es/nombre-de-tu-receta.md").includes("plantilla"));
});

// «al gusto» y compañía

test("«al gusto» rompe la CI, también entre comillas dentro de la tabla", () => {
  assert.ok(reglas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 1 | g | sal al gusto |")).includes("sin-al-gusto"));
  assert.ok(reglas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 1 | g | sal «al gusto» |")).includes("sin-al-gusto"));
});

test("citar «al gusto» entre comillas en un paso no cuenta", () => {
  assert.ok(!reglas(receta(TABLA, PASO.replace("Fríe", "Nada de «al gusto». Fríe"))).includes("sin-al-gusto"));
});

test("una línea pegada debajo de un paso es parte del paso y pasa por el linter", () => {
  const r = leer(receta(TABLA, PASO + "\nAñade sal al gusto."));
  assert.equal(r.pasos.length, 1);
  assert.match(r.pasos[0].texto, /sal al gusto/);
  assert.ok(lint(r).some((p) => p.regla === "sin-al-gusto"));
});

test("sazonar sin gramos es vago; con gramos, no", () => {
  assert.ok(reglas(receta(TABLA, PASO + "\n2. Sazona con sal y pimienta.")).includes("sin-al-gusto"));
  assert.ok(!reglas(receta(TABLA, PASO + "\n2. Sazona con 1 g de sal.")).includes("sin-al-gusto"));
  assert.ok(reglas(receta(TABLA, PASO + "\n2. Añade 2 cucharadas de caldo.")).includes("sin-al-gusto"));
});

test("corregir de sal, en pequeñas cantidades y un buen chorro son vagos", () => {
  for (const paso of ["Pruébala y corrígela de sal si hace falta.", "Añade el aceite en pequeñas cantidades.", "Echa un buen chorro de aceite."]) {
    assert.ok(reglas(receta(TABLA, `${PASO}\n2. ${paso}`)).includes("sin-al-gusto"), paso);
  }
  assert.ok(!reglas(receta(TABLA, `${PASO}\n2. Pruébala: si está sosa, corrígela con 1 g de sal.`)).includes("sin-al-gusto"));
});

test("puñados, hojas sueltas y unos cuantos se marcan", () => {
  for (const paso of ["Añade un puñado de perejil.", "Añade unas hojas de perejil.", "Añade unas ramitas de tomillo.", "Añade varias ramitas de tomillo."]) {
    assert.ok(reglas(receta(TABLA, `${PASO}\n2. ${paso}`)).includes("sin-al-gusto"), paso);
  }
  // En un paso, «unos cuencos» no es una cantidad.
  assert.ok(!reglas(receta(TABLA, `${PASO}\n2. Sírvelo en unos cuencos.`)).includes("sin-al-gusto"));
  // Con cifra no es vago, y «unos 3 min» es una duración.
  assert.ok(!reglas(receta(TABLA, `${PASO}\n2. Deja reposar unos 3 min y sirve en unas 4 raciones.`)).includes("sin-al-gusto"));
});

test("«un poco» es vago como cantidad, no como grado", () => {
  assert.ok(reglas(receta(TABLA, `${PASO}\n2. Añade un poco de aceite.`)).includes("sin-al-gusto"));
  assert.ok(!reglas(receta(TABLA, `${PASO}\n2. Deja la masa un poco subida en el borde 5 min.`)).includes("sin-al-gusto"));
  // En la descripción es prosa.
  assert.ok(!reglas(receta(TABLA, PASO, { descripcion: "Huevos con un poco de su aceite." })).includes("sin-al-gusto"));
});

test("en inglés: a few, some, a handful y a pinch se marcan", () => {
  for (const paso of ["Add a few slices of onion.", "Add some parsley.", "Add a handful of parsley.", "Add a pinch of pepper.", "Add a little oil."]) {
    assert.ok(reglas(recetaEn(TABLA_EN, `${PASO_EN}\n2. ${paso}`), EN).includes("sin-al-gusto"), paso);
  }
});

test("en inglés: some como pronombre, a little como grado y season como sustantivo no son vagos", () => {
  for (const paso of ["Serve, leaving some of the eggs showing.", "It should be a little saltier than you like.", "Use tomatoes in season.", "Some may be left over."]) {
    assert.ok(!reglas(recetaEn(TABLA_EN, `${PASO_EN}\n2. ${paso}`), EN).includes("sin-al-gusto"), paso);
  }
  assert.ok(reglas(recetaEn(TABLA_EN, `${PASO_EN}\n2. Season with salt.`), EN).includes("sin-al-gusto"));
  assert.ok(!reglas(recetaEn(TABLA_EN, `${PASO_EN}\n2. Serve in some bowls.`), EN).includes("sin-al-gusto"));
  // «Season to taste» es un fallo, no dos.
  assert.equal(problemas(recetaEn(TABLA_EN, `${PASO_EN}\n2. Season to taste.`), EN).filter((p) => p.regla === "sin-al-gusto").length, 1);
  // En las notas, «some people…» es prosa.
  assert.ok(!reglas(recetaEn(TABLA_EN, PASO_EN, { notas: "Some cooks add cumin." }), EN).includes("sin-al-gusto"));
});

test("falsos positivos conocidos: vaso de la batidora, papel de cocina, congelar 24 h", () => {
  const t = receta(
    TABLA,
    "1. Pon los huevos en el vaso de la batidora y sécalos con papel de cocina.\n2. Congela el pescado 24 h a -20 °C antes de empezar.\n3. Fríe los huevos 3 min a fuego medio con el aceite y la sal.",
  );
  const rs = reglas(t);
  for (const r of ["sin-al-gusto", "tiempo-total", "tiempo"]) assert.ok(!rs.includes(r), rs.join());
  assert.ok(reglas(t.replace("en el vaso de la batidora", "con un vaso de leche")).includes("sin-al-gusto"));
});

// Tiempos, horno y temperaturas

test("paso con fuego sin minutos", () => {
  assert.ok(reglas(receta(TABLA, PASO.replace("Fríe los huevos 3 min", "Fríe los huevos"))).includes("tiempo"));
  assert.ok(reglas(receta(TABLA, "1. Pon los huevos con el aceite y la sal y dóralos a fuego medio.")).includes("tiempo"));
  assert.ok(reglas(receta(TABLA, PASO + "\n2. Deja que hierva y aparta.")).includes("tiempo"));
});

test("«mientras» solo excluye la subordinada", () => {
  assert.ok(reglas(receta(TABLA, "1. Mientras, cuece los huevos con el aceite y la sal.")).includes("tiempo"));
  assert.ok(!reglas(receta(TABLA, "1. Mientras el agua hierve, bate los huevos con el aceite y la sal.")).includes("tiempo"));
});

test("subordinadas de tiempo («cuando hierva») no son el paso", () => {
  assert.deepEqual(reglasLimpias(receta(TABLA, `${PASO}\n2. Cuando hierva, añade la sal.`)), []);
  assert.ok(reglas(receta(TABLA, `${PASO}\n2. Cuando esté caliente, fríe el resto.`)).includes("tiempo"));
});

test("calentar el horno sin °C: un solo error, el del horno", () => {
  assert.deepEqual(reglasLimpias(receta(TABLA, `${PASO}\n2. Calienta el horno.`)), ["horno"]);
});

test("«reduce el fuego» no es una cocción", () => {
  assert.ok(!reglas(receta(TABLA, PASO + "\n2. Reduce el fuego al mínimo y sirve.")).includes("tiempo"));
});

test("sustantivos y adjetivos que parecen verbos: sal marina, el asa, alubia pocha, la cocina", () => {
  for (const paso of ["Añade la sal marina.", "Coge la sartén por el asa y sirve.", "Sirve con alubia pocha.", "Lleva los huevos a la cocina.", "Añade el polvo de hornear."]) {
    assert.deepEqual(reglasLimpias(receta(TABLA, `${PASO}\n2. ${paso}`)), [], paso);
  }
  // Como verbo siguen contando.
  for (const paso of ["Marina el pollo.", "Lava los pimientos y ásalos.", "Pela los ajos y asa los pimientos.", "Tapa y cocina a fuego lento."]) {
    assert.ok(reglas(receta(TABLA, `${PASO}\n2. ${paso}`)).includes("tiempo"), paso);
  }
});

test("en inglés: bring to a boil, on the grill, golden brown y brown sugar no piden minutos", () => {
  for (const paso of ["Bring the oil to a boil.", "Put the eggs on the grill.", "Cook until golden brown, 3 min.", "Mix the rest with the brown sugar.", "Remove from the heat."]) {
    assert.deepEqual(reglasLimpias(recetaEn(TABLA_EN, `${PASO_EN}\n2. ${paso}`), EN), [], paso);
  }
  assert.ok(reglas(recetaEn(TABLA_EN, `${PASO_EN}\n2. Let the eggs rest.`), EN).includes("tiempo"));
});

test("precalentar el horno con °C basta, sin minutos", () => {
  assert.deepEqual(reglas(receta(TABLA, "1. Precalienta el horno a 180 °C.\n" + PASO.replace("1.", "2."))), []);
});

test("horno sin temperatura; sacar del horno no la necesita", () => {
  assert.ok(reglas(receta(TABLA, "1. Hornea los huevos 12 min con el aceite y la sal.")).includes("horno"));
  assert.ok(reglas(receta(TABLA, PASO + "\n2. Mete en el horno precalentado 20 min.")).includes("horno"));
  assert.deepEqual(reglasLimpias(receta(TABLA, `1. Precalienta el horno a 200 °C.\n2. ${PASO.slice(3)}\n3. Saca la bandeja del horno y sirve.`)), []);
  assert.deepEqual(reglasLimpias(receta(TABLA, `${PASO}\n2. Forra la bandeja con papel de horno.`)), []);
});

test("°F: un solo error, con la conversión a °C", () => {
  const ps = problemas(recetaEn(TABLA_EN, "1. Bake the eggs with the oil and salt for 10 min at 350 °F."), EN).filter((p) => p.gravedad === "error");
  assert.equal(ps.length, 1);
  assert.equal(ps[0].regla, "unidades-imperiales");
  assert.match(ps[0].mensaje, /175 °C/);
});

test("más de 300 grados: sugiere que son °F y da los °C", () => {
  const p = problemas(receta(TABLA, PASO + "\n2. Hornea 20 min a 350 grados.")).find((x) => x.regla === "unidades-imperiales");
  assert.match(p.mensaje, /175 °C/);
});

test("la equivalencia imperial al lado de la métrica no molesta", () => {
  for (const paso of ["Bake at 180 °C (350 °F) for 20 min.", "Line a 23 cm (9 inch) tin with the eggs.", "Add 200 g (7 oz) of eggs."]) {
    assert.deepEqual(reglasLimpias(recetaEn(TABLA_EN, `${PASO_EN}\n2. ${paso}`), EN), [], paso);
  }
});

test("onzas, libras y tazas en los pasos dan su equivalencia", () => {
  const ps = problemas(recetaEn(TABLA_EN, `${PASO_EN}\n2. Add 8 oz of cheese, 1 lb of potatoes and 2 cups of milk.`), EN).filter((p) => p.regla === "unidades-imperiales");
  assert.equal(ps.length, 3);
  assert.match(ps[0].mensaje, /225 g/);
  assert.match(ps[1].mensaje, /455 g/);
  assert.match(ps[2].mensaje, /480 ml/);
});

// Tabla de ingredientes

test("unidades caseras: error con la conversión; en modo permisivo, aviso", () => {
  const r = leer(receta("| 2 | ud | huevos |\n| 1 | cucharada | aceite |\n| 1 | g | sal |"));
  const p = lint(r).find((x) => x.regla === "unidad");
  assert.match(p.mensaje, /15 ml/);
  assert.equal(lint(r, { permisivo: true }).find((x) => x.regla === "unidad").gravedad, "aviso");
});

test("dientes y hojas en la columna de la unidad: se cuentan con ud", () => {
  const p = problemas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 1 | g | sal |\n| 2 | dientes | ajo |")).find((x) => x.regla === "unidad");
  assert.match(p.mensaje, /«2 \| ud \| dientes de ajo»/);
});

test("unidad vacía, cantidad 0 y cantidad con la unidad pegada: mensajes que dicen qué hacer", () => {
  const ps = problemas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 0 | g | sal |\n| 3 |  | perejil |\n| 200 g |  | harina |"));
  const mensajes = ps.map((p) => p.mensaje).join("\n");
  assert.match(mensajes, /«sal» con cantidad 0/);
  assert.match(mensajes, /Falta la unidad de «perejil»/);
  assert.match(mensajes, /quecocino arregla/);
  assert.doesNotMatch(mensajes, /no es un número|\(vacía\)/);
});

test("en inglés la unidad de recuento es pcs, y ud se sigue aceptando", () => {
  assert.deepEqual(problemas(recetaEn(TABLA_EN.replace("pcs", "ud")), EN), []);
  const p = problemas(recetaEn(TABLA_EN + "\n| 1 | bunch | parsley |", PASO_EN + "\n2. Add the parsley."), EN).find((x) => x.regla === "unidad");
  assert.match(p.mensaje, /pcs/);
  assert.doesNotMatch(p.mensaje, /\bud\b/);
});

test("la sal no se cuenta por unidades", () => {
  assert.ok(reglas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 1 | ud | sal |")).includes("unidad"));
});

test("cantidad que no es un número y «1.500» ambiguo", () => {
  assert.ok(reglas(receta("| unos 2 | ud | huevos |\n| 15 | ml | aceite |\n| 1 | g | sal |")).includes("cantidad"));
  const p = problemas(receta("| 1.500 | g | patatas |\n" + TABLA, PASO + "\n2. Cuece las patatas 20 min.")).find((x) => x.regla === "cantidad");
  assert.match(p.mensaje, /«1500»/);
  assert.match(p.mensaje, /«1,5»/);
});

test("cantidades desmesuradas por ración: aviso; la sal tiene su propio tope", () => {
  const ps = problemas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 60 | g | sal |\n| 4 | kg | patatas |", PASO + "\n2. Cuece las patatas 20 min."));
  const desmesuradas = ps.filter((p) => p.regla === "cantidad-desmesurada");
  assert.equal(desmesuradas.length, 2);
  assert.ok(desmesuradas.every((p) => p.gravedad === "aviso"));
  assert.match(desmesuradas[0].mensaje, /30 g de sal por ración/);
  // Lo fijo (aceite para freír) y la mantequilla sin sal no cuentan.
  assert.ok(!reglas(receta("| 2 | ud | huevos |\n| =4 | l | aceite |\n| 1 | g | sal |\n| 60 | g | mantequilla sin sal |", PASO + "\n2. Añade la mantequilla.")).includes("cantidad-desmesurada"));
});

test("ingredientes en lista en vez de tabla", () => {
  const t = receta("").replace("| Cantidad | Unidad | Ingrediente |\n|---:|---|---|\n", "- 2 huevos\n");
  assert.ok(reglas(t).includes("tabla-ingredientes"));
});

test("dos filas del mismo ingrediente con usos distintos no son duplicado", () => {
  assert.ok(!reglas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 10 | ml | aceite, para la sartén |\n| 1 | g | sal |")).includes("duplicado"));
  assert.ok(reglas(receta("| 2 | ud | huevos |\n| 15 | ml | aceite |\n| 10 | ml | aceite |\n| 1 | g | sal |")).includes("duplicado"));
});

test("un ingrediente opcional en su fila no da avisos", () => {
  assert.deepEqual(reglas(receta(TABLA + "\n| 1 | ud | ramita de canela, opcional |", PASO + "\n2. Añade la canela.")), []);
});

// Dietas

test("vegetariana con jamón o caldo de pollo: error", () => {
  for (const ing of ["jamón serrano", "caldo de pollo", "anchoas en aceite", "manteca de cerdo", "gelatina neutra"]) {
    const t = receta(`${TABLA}\n| 50 | g | ${ing} |`, PASO, { fm: "etiquetas: [vegetariana]\n" });
    assert.ok(reglas(t).includes("dieta"), ing);
  }
});

test("vegana con huevo, leche, mantequilla o miel: error; vegetariana con ellos, no", () => {
  for (const ing of ["leche entera", "mantequilla", "queso manchego", "miel", "nata para montar", "manteca"]) {
    const tabla = `| 15 | ml | aceite |\n| 50 | g | ${ing} |`;
    assert.ok(reglas(receta(tabla, PASO, { fm: "etiquetas: [vegana]\n" })).includes("dieta"), ing);
    assert.ok(!reglas(receta(tabla, PASO, { fm: "etiquetas: [vegetariana]\n" })).includes("dieta"), ing);
  }
  assert.ok(reglas(receta(TABLA, PASO, { fm: "etiquetas: [vegana]\n" })).includes("dieta"));
});

test("versiones vegetales no chocan con la dieta", () => {
  for (const ing of ["leche de almendra", "leche de coco", "mantequilla vegetal", "caldo de verduras", "manteca de cacao", "carne de membrillo", "nuez moscada", "aceitunas sin hueso"]) {
    const t = receta(`| 15 | ml | aceite |\n| 1 | g | sal |\n| 50 | g | ${ing} |`, "1. Fríe la sal 3 min a fuego medio con el aceite.", { fm: "etiquetas: [vegana]\n" });
    assert.ok(!reglas(t).includes("dieta"), ing);
  }
});

test("dieta en inglés", () => {
  assert.ok(reglas(recetaEn(`${TABLA_EN}\n| 50 | g | bacon |`, PASO_EN, { fm: "tags: [vegetarian]\n" }), EN).includes("dieta"));
  assert.ok(reglas(recetaEn(TABLA_EN, PASO_EN, { fm: "tags: [vegan]\n" }), EN).includes("dieta"));
  const vegana = "| 15 | ml | oil |\n| 1 | g | salt |\n| 100 | ml | coconut milk |\n| 20 | g | peanut butter |\n| 300 | ml | vegetable stock |";
  assert.ok(!reglas(recetaEn(vegana, "1. Fry the salt in the oil for 3 min over medium heat.", { fm: "tags: [vegan]\n" }), EN).includes("dieta"));
});

test("lo opcional no rompe la dieta: en la fila, en el grupo o en las notas", () => {
  const fm = { fm: "etiquetas: [vegetariana]\n" };
  assert.ok(!reglas(receta(`${TABLA}\n| 30 | g | jamón (opcional) |`, PASO, fm)).includes("dieta"));
  assert.ok(!reglas(receta(`${TABLA}\n| 30 | g | jamón |`, PASO, { ...fm, notas: "El jamón es opcional: sin él sigue siendo un plato completo." })).includes("dieta"));
  assert.ok(reglas(receta(`${TABLA}\n| 30 | g | jamón |`, PASO, { ...fm, notas: "El orégano es opcional." })).includes("dieta"));
});

// Front matter e idioma

test("nombre de archivo con tildes o mayúsculas", () => {
  assert.ok(reglas(receta(), "recetas/es/Tortilla Española.md").includes("nombre-archivo"));
});

test("modo estricto exige cocinada_por", () => {
  const t = receta().replace("cocinada_por: [alguien]", "cocinada_por: []");
  assert.ok(!reglas(t).includes("sin-probar"));
  assert.ok(reglas(t, undefined, { estricto: true }).includes("sin-probar"));
});

test("referencias: tienen que ser URL https", () => {
  const t = receta(TABLA, PASO, { fm: "referencias:\n  - https://ejemplo.org/receta\n  - http://inseguro.org/x\n" });
  assert.equal(leer(t).meta.referencias.length, 2);
  assert.ok(reglas(t).includes("referencias"));
});

test("error de YAML con la pista de las comillas, en el idioma de la receta", () => {
  const p = problemas(receta().replace("titulo: Prueba", "titulo: Caldo: el de mi abuela")).find((x) => x.regla === "front-matter");
  assert.match(p.mensaje, /comillas/);
  const q = problemas(recetaEn().replace("title: Test", "title: Stew: the long one"), EN).find((x) => x.regla === "front-matter");
  assert.match(q.mensaje, /quotes/);
});

test("el idioma sale de las claves y los encabezados, no de la carpeta", () => {
  assert.equal(leer(recetaEn(), "recipes/test.md").idioma, "en");
  assert.equal(leer(receta(), "cookbook/en/prueba.md").idioma, "es");
  assert.equal(leer(receta().replace("titulo: Prueba", "titulo: Prueba\nidioma: en"), "recetas/es/p.md").idioma, "en");
  // Sin pistas, la carpeta desempata.
  assert.equal(leer("Sin nada.", "recetas/en/x.md").idioma, "en");
  assert.equal(leer("Sin nada.", "x.md").idioma, "es");
  // Y los mensajes salen en ese idioma.
  const p = problemas(recetaEn("| 2 | pcs | eggs |\n| 1 | g | salt to taste |\n| 15 | ml | oil |"), "recipes/test.md").find((x) => x.regla === "sin-al-gusto");
  assert.match(p.mensaje, /weigh what you use/);
});

test("«## Ingredientes (para 4)» y «## Pasos:» se reconocen", () => {
  const r = leer(receta().replace("## Ingredientes", "## Ingredientes (para 2)").replace("## Pasos", "## Pasos:"));
  assert.equal(r.ingredientes.length, 3);
  assert.equal(r.pasos.length, 1);
});

test("los mensajes no llevan rayas de adorno ni restos de otras versiones", () => {
  const ps = [
    ...problemas(receta("| 1.500 | g | patatas |\n| 1 | taza | leche |\n| 0 | g | sal |\n| 2 |  | huevos |", "1. Hornea las patatas 20 min a 400 °F.\n2. Añade un chorrito de aceite.")),
    ...problemas(recetaEn("| 1 | cup | milk |\n| 2 | | eggs |", "1. Bake for 20 min at 400 °F.\n2. Add a splash of oil."), EN),
  ];
  for (const p of ps) assert.doesNotMatch(p.mensaje, /—|undefined|NaN|\(vacía\)/, p.mensaje);
});

// Colección

test("títulos repetidos avisan; nombres de archivo repetidos en el mismo idioma son error", () => {
  const a = leer(receta(), "recetas/es/a.md");
  const b = leer(receta(), "recetas/es/b.md");
  assert.ok(lintColeccion([a, b]).get("recetas/es/a.md").some((p) => p.regla === "duplicado" && p.gravedad === "aviso"));
  const c = leer(receta(), "otra/es/a.md");
  assert.ok(lintColeccion([a, c]).get("otra/es/a.md").some((p) => p.regla === "duplicado" && p.gravedad === "error"));
  const d = leer(recetaEn().replace("cook: 10", "cook: 20"), "recetas/en/a.md");
  assert.equal(lintColeccion([a, d]).size, 0);
});

// Traducciones: la receta inglesa da los mismos números que su pareja española

const traduccion = (es, en, rutaEs = "recetas/es/a.md", rutaEn = "recetas/en/a.md") =>
  (lintColeccion([leer(es, rutaEs), leer(en, rutaEn)]).get(rutaEn) ?? []).filter((p) => p.regla === "traduccion");
const ES_COMPLETA = receta(TABLA, PASO + "\n2. Hornea 10 min a 180 °C con 1,5 kg de patata.", { notas: "- Sin aceite: 25 min a 160 °C." });
const EN_COMPLETA = recetaEn(TABLA_EN, PASO_EN + "\n2. Bake for 10 min at 180 °C with 1.5 kg of potato.", { notas: "- Without oil: 25 min at 160 °C." }).replace("cook: 10", "cook: 20");

test("traducción: con los mismos números no dice nada (ud = pcs, 1 kg = 1000 g, 1,5 = 1.5)", () => {
  assert.deepEqual(traduccion(ES_COMPLETA, EN_COMPLETA), []);
  const es = ES_COMPLETA.replace("| 1 | g | sal |", "| 1 | g | sal |\n| 1,5 | kg | patata |");
  assert.deepEqual(traduccion(es, EN_COMPLETA.replace("| 1 | g | salt |", "| 1 | g | salt |\n| 1500 | g | potato |")), []);
  // Las palabras cuentan como cifras: «media hora» = «half an hour», «2 h y media» = «2 h 30 min».
  assert.deepEqual(traduccion(ES_COMPLETA.replace("25 min a", "media hora a"), EN_COMPLETA.replace("25 min at", "half an hour at")), []);
  assert.deepEqual(traduccion(ES_COMPLETA.replace("25 min a", "2 h y media a"), EN_COMPLETA.replace("25 min at", "2 h 30 min at")), []);
});

test("traducción: cantidades, unidades, raciones, tiempos y temperaturas distintos son error en la inglesa", () => {
  const casos = [
    [EN_COMPLETA.replace("| 1 | g | salt |", "| 2 | g | salt |"), /“2 g salt” doesn't match row 3.*“1 g sal”/],
    [EN_COMPLETA.replace("| 2 | pcs | eggs |", "| 2 | g | eggs |"), /row 1/],
    [EN_COMPLETA.replace("| 1 | g | salt |", "| =1 | g | salt |"), /row 3/],
    [EN_COMPLETA.replace("| 1 | g | salt |", ""), /2 ingredients, but the Spanish recipe has 3/],
    [EN_COMPLETA.replace("servings: 2", "servings: 4"), /Servings: 4, but the Spanish recipe says 2/],
    [EN_COMPLETA.replace("difficulty: 1", "difficulty: 2"), /Difficulty: 2/],
    [EN_COMPLETA.replace("cook: 20", "cook: 25"), /time\.cook: 25 min, but the Spanish recipe says 20/],
    [EN_COMPLETA.replace("for 3 min", "for 4 min"), /Step 1: times 4 min, but the Spanish step says 3 min/],
    [EN_COMPLETA.replace("Bake for 10 min", "Bake for 12 min"), /Step 2: times 12/],
    [EN_COMPLETA.replace("at 180 °C", "at 200 °C"), /Step 2: temperatures 200 °C, but the Spanish step says 180 °C/],
    [EN_COMPLETA.replace("1.5 kg", "1 kg"), /Step 2: amounts 1000 g, but the Spanish step says 1500 g/],
    [EN_COMPLETA.replace("at 160 °C", "at 170 °C"), /The notes give temperatures/],
    [EN_COMPLETA.replace("- Without oil: 25 min", "- Without oil: 30 min"), /The notes give times/],
    [EN_COMPLETA.replace("\n2. Bake", "\n\nBake"), /steps|Step/],
  ];
  for (const [en, re] of casos) {
    const ps = traduccion(ES_COMPLETA, en);
    assert.ok(ps.length >= 1, String(re));
    assert.ok(ps.every((p) => p.gravedad === "error"));
    assert.ok(ps.some((p) => re.test(p.mensaje)), `${re} → ${ps.map((p) => p.mensaje).join(" | ")}`);
    assert.ok(ps.every((p) => p.mensaje.includes("recetas/es/a.md")));
  }
});

test("traducción: sin pareja española, o con otra receta de nombre distinto, no se compara", () => {
  const distinta = EN_COMPLETA.replace("servings: 2", "servings: 6");
  assert.deepEqual(traduccion(ES_COMPLETA, distinta, "recetas/es/b.md"), []);
  assert.equal(lintColeccion([leer(distinta, "recetas/en/a.md")]).size, 0);
  // La española nunca recibe el error: se corrige la traducción.
  assert.equal(lintColeccion([leer(ES_COMPLETA, "recetas/es/a.md"), leer(distinta, "recetas/en/a.md")]).get("recetas/es/a.md"), undefined);
});

test("traducción: con dos recetarios, cada inglesa se compara con la española de su misma carpeta", () => {
  const ps = lintColeccion([
    leer(ES_COMPLETA, "uno/es/a.md"),
    leer(ES_COMPLETA.replace("raciones: 2", "raciones: 6"), "dos/es/a.md"),
    leer(EN_COMPLETA, "uno/en/a.md"),
  ]);
  assert.equal(ps.get("uno/en/a.md"), undefined);
});

test("todas las recetas inglesas del repo tienen pareja española con los mismos números", () => {
  const todas = leerRecetas([join(RAIZ, "recetas")], RAIZ);
  const en = todas.filter((r) => r.idioma === "en");
  assert.ok(en.length >= 1);
  const col = lintColeccion(todas);
  for (const r of en) {
    assert.ok(todas.some((x) => x.idioma === "es" && x.slug === r.slug), `${r.ruta} sin pareja en español`);
    assert.deepEqual(col.get(r.ruta) ?? [], [], r.ruta);
  }
});

// Categorías: una sola lista, con pista si escribes la de siempre
test("categoría: la lista vale en minúsculas o con mayúscula; las de costumbre reciben la buena", () => {
  const cat = (c) => problemas(receta(TABLA, PASO).replace("categoria: huevos", `categoria: ${c}`)).filter((p) => p.regla === "categoria");
  assert.equal(cat("huevos").length, 0);
  assert.equal(cat("Sopas y cremas").length, 0);
  assert.match(cat("postre")[0].mensaje, /aquí se llama «postres y dulces»/);
  assert.match(cat("aperitivo")[0].mensaje, /«entrantes y tapas»/);
  assert.match(cat("panes y masa")[0].mensaje, /desconocida\. Elige una: entrantes y tapas, ensaladas/);
  assert.match(cat("plato principal")[0].mensaje, /dice cuándo se come.*etiquetas/);
  assert.match(cat("pescados y marisco")[0].mensaje, /Elige una:.*pescados y mariscos/);
  assert.match(cat("verdúras")[0].mensaje, /se escribe «verduras»/);
});

test("categoría en inglés: lista propia y pistas en inglés", () => {
  const cat = (c) => problemas(recetaEn(TABLA_EN, PASO_EN).replace("category: eggs", `category: ${c}`)).filter((p) => p.regla === "categoria");
  assert.equal(cat("eggs").length, 0);
  assert.match(cat("dessert")[0].mensaje, /here it is called “desserts and sweets”/);
  assert.match(cat("main")[0].mensaje, /says when it is eaten/);
});

test("todas las recetas del repo usan una categoría de la lista", () => {
  const todas = leerRecetas([join(RAIZ, "recetas")], RAIZ);
  for (const r of todas) assert.equal(lint(r).filter((p) => p.regla === "categoria").length, 0, r.ruta);
});
