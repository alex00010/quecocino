// Web estática: marca, idiomas, accesibilidad, SEO, PWA y textos de «tests».
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { leerRecetas, construirWeb } from "../dist/index.js";
import { minutos, rutaEnRepo, tarjetaSvg, icono, etiquetaReferencia } from "../dist/web.js";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const receta = (idioma, slug) => join(RAIZ, "recetas", idioma, slug + ".md");
// Rutas absolutas: así la web encuentra los archivos en git (fechas y enlaces de editar).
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
  salida = mkdtempSync(join(tmpdir(), "quecocino-web3-"));
  construirWeb(leerRecetas(ARCHIVOS), { salida, url: "https://ejemplo.org/sg", repo: "u/quecocino", rama: "main" });
  // La misma web con una receta ya cocinada por alguien.
  salidaProbada = mkdtempSync(join(tmpdir(), "quecocino-web4-"));
  const rs = leerRecetas(ARCHIVOS);
  rs[2].meta.cocinadaPor = ["alguien"];
  construirWeb(rs, { salida: salidaProbada, url: "https://ejemplo.org/sg", repo: "u/quecocino", rama: "main" });
});

test("portadas por idioma: la española solo con recetas en español, /en/ solo en inglés", () => {
  const es = leer("index.html");
  const en = leer("en", "index.html");
  assert.match(es, /<html lang="es">/);
  assert.match(en, /<html lang="en">/);
  assert.equal((es.match(/class="tarjeta"/g) || []).length, 3);
  assert.equal((en.match(/class="tarjeta"/g) || []).length, 1);
  assert.ok(!es.includes("Valencian paella"));
  assert.match(en, /href="paella-valenciana\.html"/);
  // Sin filtros duplicados por idioma.
  assert.ok(!es.includes('<option value="rice">'));
  assert.ok(!en.includes('<option value="arroz">'));
  // Enlaces entre idiomas y hreflang de las portadas.
  assert.match(es, /href="en\/index\.html" hreflang="en"/);
  assert.match(en, /href="\.\.\/index\.html" hreflang="es"/);
  assert.match(es, /hreflang="en" href="https:\/\/ejemplo\.org\/sg\/en\/"/);
  for (const f of [["en", "shopping.html"], ["en", "contribute.html"]]) assert.ok(existsSync(join(salida, ...f)), f.join("/"));
});

test("receta en inglés: toda la interfaz en inglés", () => {
  const html = leer("en", "paella-valenciana.html");
  const texto = textoVisible(html);
  for (const t of ["Cooking mode", "Servings", "Ingredients", "Steps", "Add to shopping list", "Will you be the first to cook it?", "Recipes", "Difficulty"]) assert.ok(texto.includes(t), t);
  for (const t of ["Modo cocina", "Raciones", "Ingredientes", "Pasos", "Añadir a la lista", "Recetas /", "Preparación"]) assert.ok(!texto.includes(t), t);
  assert.match(html, /template=la-he-cocinado\.yml&amp;title=I%20cooked%20it%3A%20/);
  assert.match(texto, /Tell us how it went/);
});

test("tiempos en h y min, sin ceros", () => {
  assert.equal(minutos(45), "45 min");
  assert.equal(minutos(60), "1 h");
  assert.equal(minutos(130), "2 h 10 min");
  assert.equal(minutos(720), "12 h");
  const [r] = leerRecetas([ARCHIVOS[3]]);
  r.meta.tiempo = { preparacion: 15, coccion: 0, reposo: 130 };
  const s = mkdtempSync(join(tmpdir(), "quecocino-web5-"));
  construirWeb([r], { salida: s, rama: "main" });
  const texto = textoVisible(readFileSync(join(s, "r", "guacamole.html"), "utf8"));
  assert.ok(!/\b0 min\b/.test(texto), "ningún «0 min»");
  assert.ok(!texto.includes("130 min"));
  assert.match(texto, /Reposo 2 h 10 min/);
  assert.ok(!texto.includes("Cocción"), "la cocción a cero no se muestra");
});

test("enlace de editar relativo a la raíz del repo, sin «..»", () => {
  assert.equal(rutaEnRepo("../recetas/es/x.md"), "recetas/es/x.md");
  assert.equal(rutaEnRepo("recetas/en/x.md"), "recetas/en/x.md");
  assert.equal(rutaEnRepo("..\\..\\recetas\\es\\x.md"), "recetas/es/x.md");
  const html = leer("r", "paella-valenciana.html");
  const editar = html.match(/https:\/\/github\.com\/u\/quecocino\/edit\/[^"]+/g);
  assert.ok(editar?.length);
  for (const e of editar) assert.equal(e, "https://github.com/u/quecocino/edit/main/recetas/es/paella-valenciana.md");
});

test("sin emojis como iconos: iconos SVG en línea", () => {
  const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{23F0}-\u{23FA}]/u;
  for (const f of [["index.html"], ["en", "index.html"], ["r", "paella-valenciana.html"], ["compra.html"], ["aportar.html"], ["404.html"]]) {
    const html = leer(...f);
    const m = textoVisible(html).match(emoji);
    assert.equal(m, null, `${f.join("/")}: ${m?.[0]}`);
  }
  assert.match(icono("reloj"), /^<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"/);
  assert.ok(!readFileSync(join(salida, "app.js"), "utf8").match(emoji), "app.js tampoco");
  assert.ok(!/translateY|scale\(1\.0/.test(readFileSync(join(salida, "estilos.css"), "utf8")), "la tarjeta no crece al pasar el ratón");
});

test("accesibilidad: casillas con nombre, encabezados en orden, pasos con botón", () => {
  const html = leer("r", "paella-valenciana.html");
  const casillas = [...html.matchAll(/<input type="checkbox" aria-labelledby="(c\d+) (n\d+)">/g)];
  assert.ok(casillas.length >= 10);
  for (const [, c, n] of casillas) {
    assert.ok(html.includes(`id="${c}"`), c);
    assert.ok(html.includes(`id="${n}"`), n);
  }
  assert.match(html, /<button type="button" class="num" aria-pressed="false" aria-label="Paso 1: marcar como hecho">1<\/button>/);
  const indice = leer("index.html");
  const niveles = [...indice.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]));
  for (let i = 1; i < niveles.length; i++) assert.ok(niveles[i] <= niveles[i - 1] + 1, `salto de h${niveles[i - 1]} a h${niveles[i]}`);
  const css = readFileSync(join(salida, "estilos.css"), "utf8");
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("SEO: og:type article, JSON-LD Recipe completo y sitemap con lastmod", () => {
  const html = leer("r", "paella-valenciana.html");
  assert.match(html, /<meta property="og:type" content="article">/);
  assert.match(leer("index.html"), /<meta property="og:type" content="website">/);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld["@type"], "Recipe");
  assert.ok(ld.name && ld.description);
  assert.ok(Array.isArray(ld.recipeIngredient) && ld.recipeIngredient.length >= 5);
  assert.ok(ld.recipeInstructions.every((p) => p["@type"] === "HowToStep" && p.text));
  for (const k of ["totalTime", "prepTime", "cookTime"]) assert.match(ld[k], /^PT(\d+H)?(\d+M)?$/, k);
  assert.ok(ld.recipeYield);
  assert.ok(Array.isArray(ld.image) && ld.image.length === 3);
  assert.match(ld.dateModified, /^\d{4}-\d{2}-\d{2}T/);
  const mapa = leer("sitemap.xml");
  assert.match(mapa, /<loc>https:\/\/ejemplo\.org\/sg\/r\/paella-valenciana\.html<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  assert.match(mapa, /<loc>https:\/\/ejemplo\.org\/sg\/en\/<\/loc>/);
  assert.match(html, /hreflang="en" href="https:\/\/ejemplo\.org\/sg\/en\/paella-valenciana\.html"/);
});

test("PWA: iconos PNG con maskable y service worker con versión", () => {
  const m = JSON.parse(leer("manifest.webmanifest"));
  const tam = m.icons.map((i) => `${i.sizes}:${i.purpose ?? ""}`);
  assert.ok(tam.includes("192x192:any") && tam.includes("512x512:any") && tam.includes("512x512:maskable"), tam.join());
  for (const i of m.icons) assert.ok(existsSync(join(salida, i.src)), i.src);
  const sw = leer("sw.js");
  assert.ok(!sw.includes("__VERSION__"));
  assert.match(sw, /const VERSION = "[0-9a-f]{10}"/);
  assert.match(sw, /ESPERA_MS = 3000/);
  assert.match(sw, /MAXIMO = \d+/);
  const version = sw.match(/const VERSION = "([0-9a-f]+)"/)[1];
  assert.match(leer("index.html"), new RegExp(`estilos\\.css\\?v=${version}`));
  const app = leer("app.js");
  assert.match(app, /quecocino-temporizadores/);
  assert.match(app, /wakeLock/);
  assert.match(app, /showNotification/);
  // escalarIngrediente escala también el paréntesis del nombre: la web le pasa siempre un nombre.
  for (const m of app.matchAll(/const ing = \{[^}]*\}/g)) assert.match(m[0], /nombre:/, m[0]);
  assert.match(leer("sw.js"), /compra\.json/);
  assert.ok(existsSync(join(salida, "compra.json")));
});

// Markdown, cantidades vivas y web completa del repo.

test("Markdown en línea: párrafos, enlaces con asteriscos y nada de javascript:", async () => {
  const { enLinea, bloque } = await import("../dist/web.js");
  assert.equal(bloque("uno\ndos\n\ntres"), "<p>uno dos</p>\n<p>tres</p>");
  assert.equal(enLinea("[x](https://a.com/*a*b*)"), '<a href="https://a.com/*a*b*" rel="nofollow noopener">x</a>');
  assert.ok(!enLinea("[x](javascript:alert(1))").includes("<a"));
});

test("cantidades vivas: no escalan pesos por pieza, por ración, recipientes ni fijos", async () => {
  const { cantidadesVivas } = await import("../dist/web.js");
  const vivas = (html, fijos) => (cantidadesVivas(html, fijos).match(/class="q"/g) || []).length;
  assert.equal(vivas("mide 375 ml por ración (1500 ml para 4)"), 0);
  assert.equal(vivas("Divide la masa en 12 bolas de unos 42 g."), 0);
  assert.equal(vivas("huevos M (unos 55 g cada uno)"), 0);
  assert.equal(vivas("hierve el repollo en la cazuela de 3 l"), 0);
  assert.equal(vivas("Lleva 5 l de agua a ebullición", [{ cantidad: 5, unidad: "l" }]), 0);
  assert.equal(vivas("Añade 4 g de sal y 200 ml de caldo"), 2);
});

test("web completa del repo: JSON-LD en cada receta, recetas.json, 404, favicon e imagen social", () => {
  const s = mkdtempSync(join(tmpdir(), "quecocino-web-"));
  const recetas = leerRecetas([join(RAIZ, "recetas")], RAIZ);
  const n = construirWeb(recetas, { salida: s, url: "https://ejemplo.org/quecocino", repo: "usuario/quecocino", rama: "main" });
  assert.equal(n, recetas.length);
  const html = readFileSync(join(s, "r", "tortilla-de-patatas.html"), "utf8");
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /"@type":"Recipe"/);
  assert.match(html, /og:image" content="https:\/\/ejemplo\.org\/quecocino\//);
  assert.match(html, /data-modo-cocina/);
  for (const f of ["recetas.json", join("js", "escala.js"), "404.html", "favicon.svg", "og.png"]) assert.ok(existsSync(join(s, f)), f);
  assert.match(readFileSync(join(s, "404.html"), "utf8"), /href="https:\/\/ejemplo\.org\/quecocino\/index\.html"/);
  assert.match(readFileSync(join(s, "aportar.html"), "utf8"), /github\.com\/usuario\/quecocino\/new\/main\?filename=recetas\/es\//);
});

test("fuentes: nombre de la web y título del artículo, sin el sufijo de la web ni URLs peladas", () => {
  const u = "https://www.directoalpaladar.com/recetas-de-huevos-y-tortillas/empezando-en-la-cocina-receta-de-tortilla-de-patatas-con-cebolla";
  assert.equal(etiquetaReferencia(u, "Tortilla de patatas con cebolla: receta tradicional española paso a paso"), "Directo al Paladar · Tortilla de patatas con cebolla: receta tradicional española paso a paso");
  assert.equal(etiquetaReferencia("https://www.consumer.es/x/salmorejo.html", "Salmorejo cordobés | Consumer"), "Consumer · Salmorejo cordobés");
  assert.equal(etiquetaReferencia("https://realacademiadegastronomia.com/recetas/paella-valenciana/", "PAELLA VALENCIANA - RAG - Real Academia de Gastronomía"), "Real Academia de Gastronomía · Paella valenciana");
  assert.equal(etiquetaReferencia("https://www.abc.es/recetasderechupete/tortilla-patatas-betanzos/20807/", undefined), "ABC");
  assert.equal(etiquetaReferencia("https://ejemplo.com/a", undefined), "ejemplo.com");
});
