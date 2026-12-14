// Web para quien cocina: marca, lenguaje llano, idiomas, origen, dificultad, dieta, cantidades y modo cocina.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leerRecetas, construirWeb, origenTexto, formatoCantidad } from "../dist/index.js";
import { tarjetaSvg } from "../dist/web.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const receta = (idioma, slug) => join(RAIZ, "recetas", idioma, slug + ".md");
const ARCHIVOS = [receta("es", "paella-valenciana"), receta("en", "paella-valenciana"), receta("es", "tortilla-de-patatas"), receta("es", "guacamole")];

let salida;
let salidaProbada;
const leer = (...p) => readFileSync(join(salida, ...p), "utf8");
const textoVisible = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

before(() => {
  salida = mkdtempSync(join(tmpdir(), "quecocino-cocina-"));
  construirWeb(leerRecetas(ARCHIVOS), { salida, url: "https://ejemplo.org/sg", repo: "u/quecocino", rama: "main" });
  salidaProbada = mkdtempSync(join(tmpdir(), "quecocino-cocina2-"));
  const rs = leerRecetas(ARCHIVOS);
  rs[2].meta.cocinadaPor = ["alguien"];
  construirWeb(rs, { salida: salidaProbada, url: "https://ejemplo.org/sg", repo: "u/quecocino", rama: "main" });
});

test("marca: «¿Qué cocino?» con la báscula, sin subrayado de error ni balanza", () => {
  const html = leer("index.html");
  assert.match(html, /class="marca"[^>]*>.*<span>¿Qué cocino\?<\/span><\/a>/);
  assert.ok(!html.includes('class="ag"'));
  assert.ok(!html.includes("⚖"));
  assert.ok(!/\.marca[^}]*wavy/.test(leer("estilos.css")), "la marca ya no lleva el subrayado de error");
  assert.match(html, /<title>¿Qué cocino\?/);
  assert.match(html, /og:site_name" content="¿Qué cocino\?"/);
  assert.ok(!leer("favicon.svg").includes("M14 22l-7 14"), "el favicon ya no es la balanza de justicia");
  assert.equal(JSON.parse(leer("manifest.webmanifest")).name, "¿Qué cocino?");
});

test("tarjetas SVG: la marca nueva, el origen con el país delante y el idioma de la receta", () => {
  const [es, en] = leerRecetas([ARCHIVOS[0], ARCHIVOS[1]]);
  const a = tarjetaSvg(es, 1600, 900);
  assert.ok(!a.includes("al gusto"));
  assert.match(a, />¿Qué cocino\?</);
  assert.match(a, /España · Comunidad Valenciana/);
  assert.match(a, /raciones/);
  const b = tarjetaSvg(en, 900, 900);
  assert.match(b, /servings/);
  assert.match(b, /exact quantities/);
  assert.match(b, /and \d+ more/);
});

test("web sin jerga de programadores: ni CI, ni linter, ni tests, ni comandos", () => {
  const paginas = [["index.html"], ["en", "index.html"], ["r", "paella-valenciana.html"], ["en", "paella-valenciana.html"], ["compra.html"], ["en", "shopping.html"], ["404.html"], ["aportar.html"], ["en", "contribute.html"]];
  for (const f of paginas) {
    const texto = textoVisible(leer(...f));
    for (const jerga of [/\bCI\b/, /\blinter\b/i, /\btests?\b/i, /\bnpx\b/, /\bMCP\b/, /0 «al gusto»/, /\d+ in English\b/, /●/, /\bfijo\b/, /\bfixed\b/])
      assert.ok(!jerga.test(texto), `${f.join("/")}: ${jerga}`);
  }
  assert.match(leer("aportar.html"), /<span>Escribir mi receta<\/span>/);
  assert.match(leer("en", "contribute.html"), /<span>Write my recipe<\/span>/);
  assert.match(leer("r", "tortilla-de-patatas.html") + leer("r", "paella-valenciana.html"), /\(no cambia con las raciones\)/);
});

test("selector de idioma ES | EN en todas las páginas, hacia la página equivalente", () => {
  const ficha = leer("r", "paella-valenciana.html");
  assert.match(ficha, /class="idiomas"><span class="actual" aria-current="true"[^>]*><span aria-hidden="true">ES<\/span>/);
  assert.match(ficha, /<a href="\.\.\/en\/paella-valenciana\.html" hreflang="en"/);
  assert.match(leer("r", "tortilla-de-patatas.html"), /<a href="\.\.\/en\/index\.html" hreflang="en"/);
  assert.match(leer("en", "index.html"), /class="idiomas"><a href="\.\.\/index\.html" hreflang="es"/);
  assert.match(leer("compra.html"), /<a href="en\/shopping\.html" hreflang="en"/);
  for (const f of [["aportar.html"], ["en", "contribute.html"], ["404.html"], ["en", "shopping.html"]]) assert.match(leer(...f), /class="idiomas"/, f.join("/"));
});

test("origen siempre con el país delante", () => {
  assert.equal(origenTexto("Andalucía", "España"), "España · Andalucía");
  assert.equal(origenTexto("Toda España", "España"), "España");
  assert.equal(origenTexto("Lima", "Perú"), "Perú · Lima");
  assert.equal(origenTexto("Centro de México", "México"), "México");
  assert.equal(origenTexto("Todo México", "México"), "México");
  assert.equal(origenTexto("Río de la Plata", "Argentina"), "Argentina · Río de la Plata");
  assert.equal(origenTexto("All of Spain", "Spain"), "Spain");
  assert.equal(origenTexto("Andalusia", "Spain"), "Spain · Andalusia");
  assert.equal(origenTexto(null, "Perú"), "Perú");
  const es = leer("index.html");
  assert.match(es, /<p class="donde">España · Comunidad Valenciana<\/p>/);
  assert.match(es, /<p class="donde">España<\/p>/);
  const ficha = leer("r", "paella-valenciana.html");
  assert.match(ficha, /<dt>Origen<\/dt><dd>España · Comunidad Valenciana<\/dd>/);
  const ld = JSON.parse(ficha.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld.recipeCuisine, "España · Comunidad Valenciana");
  assert.match(leer("en", "paella-valenciana.html"), /Spain · Valencian Community/);
});

test("dificultad con palabras, categorías con mayúscula y filtro de dieta vegetariana/vegana", () => {
  const es = leer("index.html");
  assert.match(es, /<span class="dif"><span class="puntos" aria-hidden="true">(<i( class="si")?><\/i>){5}<\/span><span class="solo-lector">Dificultad: <\/span>(muy fácil|fácil|media|difícil|muy difícil)<\/span>/);
  assert.ok(!/prefers-color-scheme: dark/.test(leer("estilos.css")), "siempre en claro");
  assert.match(es, /<option value="arroces y pastas">Arroces y pastas<\/option>/);
  assert.match(es, /<option value="">Dieta<\/option><option value="vegetariana">Vegetariana<\/option><option value="vegana">Vegana<\/option>/);
  assert.match(es, /data-dieta="vegana"/);
  assert.match(es, /<span class="chip veg">Vegana<\/span>/);
  const ficha = leer("r", "paella-valenciana.html");
  assert.match(ficha, /<a href="\.\.\/index\.html\?categoria=arroces%20y%20pastas">Arroces y pastas<\/a>/);
  assert.match(ficha, /<dt>Dificultad<\/dt><dd>Difícil<\/dd>/);
  assert.match(leer("en", "paella-valenciana.html"), /<dt>Difficulty<\/dt><dd>Hard<\/dd>/);
  assert.match(leer("app.js"), /f\.dieta === "vegetariana" && d\.dieta === "vegana"/, "una vegana sale al filtrar vegetariana");
});

test("cantidades grandes legibles al mostrar: 1,6 l y 1,2 kg (punto en inglés); los archivos no cambian", () => {
  assert.equal(formatoCantidad({ cantidad: 1500, unidad: "ml" }, "es"), "1,5 l");
  assert.equal(formatoCantidad({ cantidad: 1200, unidad: "g" }, "es"), "1,2 kg");
  assert.equal(formatoCantidad({ cantidad: 1200, unidad: "g" }, "en"), "1.2 kg");
  assert.equal(formatoCantidad({ cantidad: 1125, unidad: "g" }, "es"), "1125 g");
  assert.equal(formatoCantidad({ cantidad: 800, unidad: "ml" }, "es"), "800 ml");
  const es = leer("r", "paella-valenciana.html");
  assert.match(es, /<td class="cant" id="c\d+">1,6 l<\/td>/);
  assert.match(es, /<span class="q" data-q="[\d.]+" data-u="m?l">1,6 l<\/span>/);
  assert.match(leer("en", "paella-valenciana.html"), />1\.6 l</);
  // El archivo sigue en gramos; solo cambia cómo se enseña.
  assert.match(readFileSync(receta("es", "gazpacho-andaluz"), "utf8"), /\| 1000 \| g \|/);
  assert.equal(formatoCantidad({ cantidad: 1000, unidad: "g" }, "es"), "1 kg");
});

test("sin probar: llamamiento llano en la portada y en la ficha; con alguien, insignia", () => {
  const es = leer("index.html");
  assert.match(textoVisible(es), /aún nadie las ha cocinado con estos números exactos\. Cocina una y cuéntanos cómo salió\s?\./);
  // El enlace va al formulario «La he cocinado» (sin JavaScript) y abre la ventana (con él).
  assert.match(es, /href="https:\/\/github\.com\/u\/quecocino\/issues\/new\?template=la-he-cocinado\.yml" data-cocinado>Cocina una y cuéntanos cómo salió</);
  assert.ok(!es.includes('data-filtro="probadas"'), "sin recetas probadas no hay filtro que dé cero");
  assert.ok(!es.includes('class="probada"'));
  const ficha = leer("r", "paella-valenciana.html");
  assert.match(textoVisible(ficha), /Contrastada con 4 recetas publicadas · por probar/);
  assert.match(ficha, /<h2 id="t-prueba">¿La cocinas tú primero\?<\/h2>/);
  assert.match(ficha, /issues\/new\?template=la-he-cocinado\.yml&amp;title=La%20he%20cocinado%3A%20Paella%20valenciana&amp;receta=Paella%20valenciana%20\(recetas%2Fes%2Fpaella-valenciana\.md\)" data-cocinado>/);
  assert.match(leer("aportar.html"), /id="sin-probar"/);

  const probada = readFileSync(join(salidaProbada, "index.html"), "utf8");
  assert.match(probada, /data-filtro="probadas"/);
  assert.match(probada, /class="probada">.*Probada por 1 persona/);
  assert.match(probada, /2 recetas están sin probar todavía con estas cantidades/);
  const fichaProbada = readFileSync(join(salidaProbada, "r", "tortilla-de-patatas.html"), "utf8");
  assert.match(fichaProbada, /<h2 id="t-prueba">Probada por 1 persona<\/h2>/);
  assert.match(fichaProbada, /@alguien/);
  assert.match(fichaProbada, /data-cocinado><svg[^>]*>.*?<\/svg><span>Yo también la he cocinado<\/span>/);
});

test("modo cocina sin zoom: no cambia el tamaño de la letra ni el relleno de los pasos", () => {
  const css = leer("estilos.css");
  for (const regla of css.match(/body\.cocinando[^{]*\{[^}]*\}/g)) assert.ok(!/font-size|padding:[^;]*\d+px \d+px \d+px \d+px/.test(regla), regla);
});

test("formularios sin cuenta: escribir una receta y contar cómo salió sin registrarse; GitHub queda como segunda opción", () => {
  const s = mkdtempSync(join(tmpdir(), "quecocino-form-"));
  construirWeb(leerRecetas(ARCHIVOS), { salida: s, url: "https://ejemplo.org/sg", repo: "u/quecocino", rama: "main", formReceta: "https://tally.so/r/RECETA", formCocinado: "https://tally.so/r/COCINADO" });
  const aportar = readFileSync(join(s, "aportar.html"), "utf8");
  assert.match(aportar, /No tienes que registrarte en ningún sitio/);
  assert.match(aportar, /class="boton grande" href="https:\/\/tally\.so\/r\/RECETA\?idioma=es"/);
  assert.match(aportar, /También puedes mandarla por <a href="https:\/\/github\.com\/u\/quecocino\/issues\/new/);
  assert.ok(!/cuenta gratuita en GitHub/.test(aportar));
  const en = readFileSync(join(s, "en", "contribute.html"), "utf8");
  assert.match(en, /href="https:\/\/tally\.so\/r\/RECETA\?idioma=en"/);
  const receta = readdirSync(join(s, "r")).find((f) => f.endsWith(".html"));
  const html = readFileSync(join(s, "r", receta), "utf8");
  assert.match(html, /data-contar href="https:\/\/tally\.so\/r\/COCINADO\?receta=[^"]+&amp;archivo=recetas%2F[^"]+&amp;idioma=es"/);
  assert.match(html, /basta con elegir cómo salió/);
  // Sin formularios, todo sigue yendo a GitHub
  const g = readFileSync(join(salida, "aportar.html"), "utf8");
  assert.match(g, /cuenta gratuita en GitHub/);
});

test("formularios sin cuenta: avisar de un error en una receta tampoco pide cuenta", () => {
  const s = mkdtempSync(join(tmpdir(), "quecocino-form2-"));
  construirWeb(leerRecetas(ARCHIVOS), { salida: s, repo: "u/quecocino", rama: "main", formCocinado: "https://tally.so/r/COCINADO" });
  const html = readFileSync(join(s, "r", "guacamole.html"), "utf8");
  assert.match(html, /href="https:\/\/tally\.so\/r\/COCINADO\?[^"]*tipo=error">¿Ves un error\? Avísanos<\/a>/);
  assert.ok(!/Corrígelo en GitHub/.test(html));
});
