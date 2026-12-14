import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { coincide, filtrar, queCocino, recetaMarkdown, sumarCompra, menu } from "../dist/logica.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const datos = JSON.parse(readFileSync(join(aqui, "..", "datos", "recetas.json"), "utf8")).recetas;

test("coincide singular/plural y sin tildes", () => {
  assert.ok(coincide("patatas, peladas (agria)", "patata"));
  assert.ok(coincide("huevos L", "huevo"));
  assert.ok(coincide("Cebolla", "cebollas"));
  assert.ok(!coincide("aceite de oliva", "oliva negra"));
});

test("buscar por ingrediente y alérgeno", () => {
  assert.ok(filtrar(datos, { ingredientes: ["patata"] }).some((r) => r.slug === "tortilla-de-patatas"));
  assert.ok(!filtrar(datos, { sin_alergenos: ["huevo"] }).some((r) => r.slug === "tortilla-de-patatas"));
});

test("qué cocino: con patatas, huevos y cebolla sale la tortilla sin que falte nada", () => {
  const s = queCocino(datos, ["patatas", "huevos", "cebolla"]);
  const t = s.find((x) => x.slug === "tortilla-de-patatas");
  assert.ok(t);
  assert.deepEqual(t.te_falta, []);
});

test("receta escalada y lista de la compra", () => {
  const r = datos.find((x) => x.slug === "tortilla-de-patatas" && x.idioma === "es");
  assert.match(recetaMarkdown(r, 8), /1,5 kg patatas/);
  const l = sumarCompra(datos, [{ slug: "tortilla-de-patatas", raciones: 2 }]);
  assert.ok(l.some((x) => x.texto === "3 huevos L"));
  assert.throws(() => sumarCompra(datos, [{ slug: "no-existe" }]), /No existe/);
});

test("menú no repite y respeta el número de días", () => {
  const m = menu(datos, 3);
  assert.equal(new Set(m.map((x) => x.slug)).size, m.length);
  assert.ok(m.length <= 3);
});

test("el servidor responde por stdio (initialize, tools/list, tools/call)", async () => {
  const proc = spawn(process.execPath, [join(aqui, "..", "dist", "servidor.js")], { stdio: ["pipe", "pipe", "pipe"] });
  const respuestas = new Map();
  let buffer = "";
  proc.stdout.on("data", (d) => {
    buffer += d;
    let i;
    while ((i = buffer.indexOf("\n")) !== -1) {
      const linea = buffer.slice(0, i);
      buffer = buffer.slice(i + 1);
      if (linea.trim()) {
        const m = JSON.parse(linea);
        if (m.id !== undefined) respuestas.set(m.id, m);
      }
    }
  });
  const enviar = (m) => proc.stdin.write(JSON.stringify(m) + "\n");
  const esperar = async (id) => {
    for (let n = 0; n < 100 && !respuestas.has(id); n++) await new Promise((r) => setTimeout(r, 50));
    return respuestas.get(id);
  };
  enviar({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } } });
  const init = await esperar(1);
  assert.equal(init.result.serverInfo.name, "quecocino");
  enviar({ jsonrpc: "2.0", method: "notifications/initialized" });
  enviar({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  const lista = await esperar(2);
  const nombres = lista.result.tools.map((t) => t.name).sort();
  assert.deepEqual(nombres, ["buscar_recetas", "lista_compra", "menu", "que_cocino", "receta", "revisar_receta"]);
  for (const t of lista.result.tools) assert.ok(t.description.length > 40 && !t.description.includes("—"), t.name);
  enviar({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "receta", arguments: { slug: "tortilla-de-patatas", raciones: 2 } } });
  const llamada = await esperar(3);
  assert.match(llamada.result.content[0].text, /375 g patatas/);
  enviar({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "receta", arguments: { slug: "no-existe" } } });
  const error = await esperar(4);
  assert.equal(error.result.isError, true);
  assert.match(error.result.content[0].text, /buscar_recetas/);
  enviar({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "revisar_receta", arguments: { markdown: "# sin datos" } } });
  const revision = JSON.parse((await esperar(5)).result.content[0].text);
  assert.equal(revision.pasa, false);
  enviar({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "que_cocino", arguments: { despensa: ["garbanzos", "espinacas"] } } });
  const cocino = JSON.parse((await esperar(6)).result.content[0].text);
  assert.ok(cocino.aviso);
  assert.equal(cocino.sugerencias[0].slug, "garbanzos-con-espinacas");
  proc.kill();
});

test("alérgenos por nombre en español o inglés, y error si no se reconoce", async () => {
  const { idAlergeno } = await import("../dist/logica.js");
  assert.equal(idAlergeno("Frutos de cáscara"), "frutos-cascara");
  assert.equal(idAlergeno("nuts"), "frutos-cascara");
  assert.equal(idAlergeno("lactosa"), "lacteos");
  assert.throws(() => idAlergeno("kriptonita"), /desconocido/);
  assert.ok(!filtrar(datos, { sin_alergenos: ["frutos de cáscara"] }).some((r) => r.slug === "ajoblanco-malagueno"));
});

test("«tomate» encuentra las recetas con «tomates»", () => {
  assert.ok(coincide("tomates pera muy maduros", "tomate"));
  assert.ok(coincide("tomate", "tomates"));
  assert.ok(coincide("limones", "limón"));
  assert.ok(filtrar(datos, { ingredientes: ["tomate"] }).some((r) => r.slug === "gazpacho-andaluz"));
});

test("recetas en dos idiomas: una sola vez por defecto y se puede pedir el inglés", async () => {
  const { porSlug } = await import("../dist/logica.js");
  const tortillas = filtrar(datos, { texto: "tortilla patatas" }).filter((r) => r.slug === "tortilla-de-patatas");
  assert.equal(tortillas.length, 1);
  assert.equal(tortillas[0].idioma, "es");
  if (datos.some((r) => r.slug === "tortilla-de-patatas" && r.idioma === "en")) {
    assert.equal(porSlug(datos, "tortilla-de-patatas", "en").idioma, "en");
    assert.ok(filtrar(datos, { idioma: "en" }).every((r) => r.idioma === "en"));
  }
});

test("revisar una receta: problemas, arreglos automáticos y propuestas", async () => {
  const { revisar } = await import("../dist/logica.js");
  const md = `---
titulo: Huevos fritos
raciones: 2
tiempo: { preparacion: 2, coccion: 3 }
dificultad: 1
categoria: huevos
autor: alguien
---

## Ingredientes

| Cantidad | Unidad | Ingrediente |
|---|---|---|
| 2 | uds | huevos |
| 1 | pizca | sal |
| 50 | ml | aceite de oliva |

## Utensilios

- Sartén de 20 cm

## Pasos

1. Fríe los huevos con el aceite y la sal.
`;
  const r = revisar(md);
  assert.equal(r.idioma, "es");
  assert.equal(r.pasa, false);
  assert.ok(r.problemas.some((p) => p.regla === "tiempo"));
  assert.ok(!r.problemas.some((p) => p.regla === "nombre-archivo"));
  assert.deepEqual(r.arreglos_automaticos.map((c) => c.queda), ["| 2 | ud | huevos |"]);
  assert.deepEqual(r.propuestas.map((c) => c.propuesta), ["| 1 | g | sal |"]);
  assert.match(r.texto_arreglado, /\| 2 \| ud \| huevos \|/);
});

test("una receta en inglés sale con la interfaz en inglés", () => {
  const r = datos.find((x) => x.idioma === "en");
  if (!r) return;
  const md = recetaMarkdown(r, r.raciones * 2);
  assert.match(md, /## Ingredients/);
  assert.match(md, /Servings: /);
  assert.doesNotMatch(md, /Raciones|Ingredientes|—/);
});

test("lista de la compra: lo contable se redondea hacia arriba", () => {
  const l = sumarCompra(datos, [{ slug: "tortilla-de-patatas", raciones: 3 }]);
  for (const x of l.filter((x) => x.unidad === "ud")) assert.ok(Number.isInteger(x.cantidad), x.texto);
});
