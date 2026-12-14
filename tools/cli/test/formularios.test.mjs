// Formularios de GitHub (.github/ISSUE_TEMPLATE), los enlaces de la web que los abren y el workflow «La he cocinado».
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "yaml";
import { leerRecetas, construirWeb, CATEGORIAS_ES } from "../dist/index.js";
import { enlaceFormulario } from "../dist/web.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIR = join(RAIZ, ".github", "ISSUE_TEMPLATE");
const formulario = (f) => parse(readFileSync(join(DIR, f), "utf8"));
const formularios = readdirSync(DIR).filter((f) => f.endsWith(".yml") && f !== "config.yml");
const desdeHtml = (u) => u.replace(/&amp;/g, "&");

test("los formularios cumplen la sintaxis de GitHub", () => {
  assert.ok(formularios.length >= 3);
  const nombres = new Set();
  for (const f of formularios) {
    const y = formulario(f);
    for (const k of ["name", "description", "body"]) assert.ok(y[k], `${f}: falta ${k}`);
    assert.ok(!nombres.has(y.name), `${f}: nombre repetido`);
    nombres.add(y.name);
    assert.ok(Array.isArray(y.body) && y.body.length, f);
    const ids = new Set();
    for (const c of y.body) {
      assert.ok(["markdown", "input", "textarea", "dropdown", "checkboxes"].includes(c.type), `${f}: tipo ${c.type}`);
      if (c.type === "markdown") {
        assert.equal(c.id, undefined, `${f}: markdown sin id`);
        assert.ok(c.attributes?.value, `${f}: markdown sin value`);
        continue;
      }
      assert.match(c.id, /^[A-Za-z0-9_-]+$/, `${f}: id`);
      assert.ok(!ids.has(c.id), `${f}: id repetido ${c.id}`);
      ids.add(c.id);
      assert.ok(c.attributes?.label, `${f}: ${c.id} sin label`);
      if (c.type === "dropdown") {
        const o = c.attributes.options;
        assert.ok(o.length && new Set(o).size === o.length && o.every((x) => typeof x === "string" && x.trim()), `${f}: opciones`);
      }
      if (c.type === "checkboxes") assert.ok(c.attributes.options.every((o) => o.label), `${f}: casillas sin label`);
    }
  }
  const config = parse(readFileSync(join(DIR, "config.yml"), "utf8"));
  assert.equal(typeof config.blank_issues_enabled, "boolean");
  for (const l of config.contact_links) for (const k of ["name", "url", "about"]) assert.ok(l[k], k);
});

test("«La he cocinado» y «Mandar una receta» tienen los campos pedidos", () => {
  const c = formulario("la-he-cocinado.yml");
  assert.deepEqual(c.labels, ["probada"]);
  assert.match(c.title, /^La he cocinado: /);
  const campo = (id) => c.body.find((x) => x.id === id);
  assert.equal(campo("receta").type, "input");
  assert.deepEqual(campo("resultado").attributes.options.map((o) => o.split(" / ")[0]), ["Tal cual, salió bien", "Bien, pero cambiaría algo", "No salió bien"]);
  assert.equal(campo("cambios").type, "textarea");
  assert.equal(campo("cocina").type, "textarea");
  assert.match(campo("nombre").attributes.options[0].label, /^Acepto que mi usuario aparezca en la receta/);

  const n = formulario("receta-nueva.yml");
  assert.deepEqual(n.labels, ["receta nueva"]);
  const ids = n.body.map((x) => x.id).filter(Boolean);
  for (const id of ["plato", "origen", "raciones", "preparacion", "coccion", "reposo", "ingredientes", "pasos", "notas", "condiciones"]) assert.ok(ids.includes(id), id);
  assert.equal(n.body.find((x) => x.id === "condiciones").attributes.options.filter((o) => o.required).length, 3);
});

let s;
const leer = (...p) => readFileSync(join(s, ...p), "utf8");
before(() => {
  s = mkdtempSync(join(tmpdir(), "quecocino-form-"));
  construirWeb(leerRecetas([join(RAIZ, "recetas")], RAIZ), { salida: s, url: "https://ejemplo.org/qc", repo: "usuario/quecocino", rama: "main" });
});

test("enlaceFormulario: ?template=…&title=…&<id>=…, todo codificado", () => {
  assert.equal(
    enlaceFormulario("u/r", "la-he-cocinado.yml", { title: "La he cocinado: Flan & café", receta: "Flan (recetas/es/flan.md)" }),
    "https://github.com/u/r/issues/new?template=la-he-cocinado.yml&title=La%20he%20cocinado%3A%20Flan%20%26%20caf%C3%A9&receta=Flan%20(recetas%2Fes%2Fflan.md)",
  );
});

test("cada enlace a un formulario abre una plantilla que existe y rellena campos de texto que existen", () => {
  const paginas = [["index.html"], ["en", "index.html"], ["aportar.html"], ["en", "contribute.html"], ["r", "tortilla-de-patatas.html"], ["en", "guacamole.html"]];
  let n = 0;
  for (const p of paginas) {
    for (const [, url] of leer(...p).matchAll(/"(https:\/\/github\.com\/usuario\/quecocino\/issues\/new\?[^"]+)"/g)) {
      const q = new URL(desdeHtml(url)).searchParams;
      const plantilla = q.get("template");
      assert.ok(formularios.includes(plantilla), `${p.join("/")}: ${plantilla}`);
      const texto = formulario(plantilla).body.filter((c) => c.type === "input" || c.type === "textarea").map((c) => c.id);
      for (const k of q.keys()) if (k !== "template" && k !== "title") assert.ok(texto.includes(k), `${plantilla}: ${k} no es un campo de texto`);
      n++;
    }
  }
  assert.ok(n > 50, `enlaces: ${n}`);
});

test("ficha: el botón es un enlace directo al formulario (sin JS) y abre la ventana (con JS)", () => {
  const html = leer("r", "tortilla-de-patatas.html");
  const boton = /<a class="boton" href="([^"]+)" data-cocinado>/.exec(html);
  assert.ok(boton, "botón «La he cocinado»");
  const q = new URL(desdeHtml(boton[1])).searchParams;
  assert.equal(q.get("template"), "la-he-cocinado.yml");
  assert.equal(q.get("title"), "La he cocinado: Tortilla de patatas (con cebolla)");
  assert.equal(q.get("receta"), "Tortilla de patatas (con cebolla) (recetas/es/tortilla-de-patatas.md)");
  assert.match(html, /<dialog class="dialogo" data-dialogo-cocinado aria-labelledby="t-dialogo">/);
  assert.match(html, /<button type="button" class="dialogo-cerrar" data-cerrar aria-label="Cerrar">/);
  assert.ok(html.includes(`data-contar href="${boton[1]}">Contarlo</a>`));
  assert.match(html, /¿Sabes usar GitHub\? <a data-editar-tu href="https:\/\/github\.com\/usuario\/quecocino\/edit\/main\/recetas\/es\/tortilla-de-patatas\.md">Añade tu nombre tú mismo<\/a>/);
  assert.match(html, /Necesitas una cuenta gratuita\. Cuando lo revisemos, tu nombre aparecerá en la receta/);
  assert.ok(!/Commit changes|Propose changes/.test(html));
});

test("portada y aportar: «Si cocinas una, cuéntalo» abre la ventana con un buscador de las recetas del idioma", () => {
  const recetas = JSON.parse(leer("recetas.json")).recetas;
  for (const [pagina, idioma] of [[["index.html"], "es"], [["en", "index.html"], "en"], [["aportar.html"], "es"], [["en", "contribute.html"], "en"]]) {
    const html = leer(...pagina);
    assert.match(html, /data-cocinado>/, pagina.join("/"));
    assert.match(html, /data-buscar-receta role="combobox"/, pagina.join("/"));
    const sel = /<select id="elegir-receta" data-elegir-receta required hidden[^>]*>([\s\S]*?)<\/select>/.exec(html);
    assert.ok(sel, pagina.join("/"));
    const opciones = [...sel[1].matchAll(/<option value="([^"]*)" data-editar="([^"]+)"/g)];
    assert.equal(opciones.length, recetas.filter((r) => r.idioma === idioma).length, pagina.join("/"));
    for (const [, v, e] of opciones) {
      assert.match(new URL(desdeHtml(v)).searchParams.get("receta"), new RegExp(`\\(recetas/${idioma}/[a-z0-9-]+\\.md\\)$`));
      assert.match(e, new RegExp(`/edit/main/recetas/${idioma}/`));
    }
    assert.match(html, /<label for="buscar-receta">/);
  }
});

test("aportar: el botón principal abre «Mandar una receta» y el archivo queda como vía discreta", () => {
  const es = leer("aportar.html");
  assert.match(es, /<a class="boton grande" href="https:\/\/github\.com\/usuario\/quecocino\/issues\/new\?template=receta-nueva\.yml">/);
  assert.match(es, /¿Sabes usar GitHub\? <a href="https:\/\/github\.com\/usuario\/quecocino\/new\/main\?filename=recetas\/es\/[^"]+">Escribe la receta directamente en su formato<\/a>/);
  const en = leer("en", "contribute.html");
  assert.match(en, /<a class="boton grande" href="https:\/\/github\.com\/usuario\/quecocino\/issues\/new\?template=receta-nueva\.yml&amp;title=New%20recipe%3A%20">/);
  assert.match(en, /Do you know GitHub\? <a href="https:\/\/github\.com\/usuario\/quecocino\/new\/main\?filename=recetas\/en\//);
  for (const h of [es, en]) assert.ok(!/Commit changes|pull request|Create pull/.test(h));
});

test("workflow: del formulario a cocinada_por, validando usuario y receta", async () => {
  const m = await import(pathToFileURL(join(RAIZ, ".github", "scripts", "apuntar-probada.mjs")).href);
  const cuerpo = (resultado, casilla = "X", receta = "Tortilla de patatas (recetas/es/tortilla-de-patatas.md)") =>
    `### Receta / Recipe\n\n${receta}\n\n### ¿Cómo salió? / How did it go?\n\n${resultado}\n\n### Qué cambiarías y por qué / What would you change and why\n\n_No response_\n\n### Tu nombre en la receta / Your name on the recipe\n\n- [${casilla}] Acepto que mi usuario aparezca en la receta como persona que la ha probado. / I agree`;
  const ok = m.decidir({ cuerpo: cuerpo("Tal cual, salió bien / As written, it worked"), usuario: "ana-g", raiz: RAIZ });
  assert.equal(ok.ok, true);
  assert.equal(ok.ruta, "recetas/es/tortilla-de-patatas.md");
  assert.match(ok.nuevo, /^cocinada_por: \[ana-g\]$/m);
  assert.equal(m.decidir({ cuerpo: cuerpo("No salió bien / It did not work"), usuario: "ana", raiz: RAIZ }).ok, false);
  assert.equal(m.decidir({ cuerpo: cuerpo("Tal cual, salió bien", " "), usuario: "ana", raiz: RAIZ }).ok, false);
  assert.equal(m.decidir({ cuerpo: cuerpo("Tal cual, salió bien"), usuario: "ana; rm -rf /", raiz: RAIZ }).ok, false);
  assert.equal(m.decidir({ cuerpo: cuerpo("Tal cual, salió bien", "x", "x (recetas/es/../../README.md)"), usuario: "ana", raiz: RAIZ }).ok, false);
  assert.equal(m.decidir({ cuerpo: cuerpo("Tal cual, salió bien", "x", "x (recetas/es/no-existe.md)"), usuario: "ana", raiz: RAIZ }).ok, false);
  // Sin ruta, por el título exacto.
  assert.equal(m.decidir({ cuerpo: cuerpo("Tal cual, salió bien", "x", "Guacamole"), usuario: "ana", raiz: RAIZ }).ruta, "recetas/es/guacamole.md");
  // Listas en línea y en bloque; sin repetir.
  assert.equal(m.anadirCocinero("---\ntitulo: A\ncocinada_por: [luis]\n---\nx", "ana"), "---\ntitulo: A\ncocinada_por: [luis, ana]\n---\nx");
  assert.equal(m.anadirCocinero("---\ncooked_by:\n  - luis\nservings: 2\n---\nx", "ana"), "---\ncooked_by:\n  - luis\n  - ana\nservings: 2\n---\nx");
  assert.equal(m.anadirCocinero("---\ncocinada_por: [Ana]\n---\n", "ana"), null);
});

test("formulario de receta nueva: los tipos de plato son las categorías del linter", () => {
  const f = parse(readFileSync(join(RAIZ, ".github", "ISSUE_TEMPLATE", "receta-nueva.yml"), "utf8"));
  const cat = f.body.find((c) => c.id === "categoria");
  assert.deepEqual(cat.attributes.options.map((o) => o.toLowerCase()), CATEGORIAS_ES);
});
