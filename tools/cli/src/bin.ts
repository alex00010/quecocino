#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs, type ParseArgsConfig } from "node:util";
import { arreglar } from "./arreglar.js";
import { buscarArchivos, leerRecetas } from "./archivos.js";
import { listaCompra } from "./compra.js";
import { aCooklang } from "./cooklang.js";
import { escalar, formatoCantidad } from "./escala.js";
import { aDatos, aJsonLd } from "./exportar.js";
import { conIndice } from "./indice.js";
import { leerReceta } from "./leer.js";
import { lint, lintColeccion } from "./linter.js";
import { PLANTILLA_EN, PLANTILLA_ES } from "./plantilla.js";
import type { Idioma, Problema, Receta } from "./tipos.js";
import { construirWeb, leerFormularios } from "./web.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (n: number, t: string) => (color ? `\x1b[${n}m${t}\x1b[0m` : t);
const negrita = (t: string) => c(1, t);
const rojo = (t: string) => c(31, t);
const amarillo = (t: string) => c(33, t);
const verde = (t: string) => c(32, t);
const gris = (t: string) => c(90, t);

const AYUDA = () => `${negrita("quecocino")} ${VERSION}
Recetas donde «al gusto» rompe la CI. ${gris('Recipes where "to taste" fails CI.')}

${negrita("Uso · Usage")}  quecocino <orden> [opciones]

  ${negrita("lint")} [rutas]                  comprueba recetas (./recetas) ${gris("· check recipes")}
      --estricto  --strict      exige cocinada_por ${gris("· require cooked_by")}
      --permisivo --lenient     cucharadas como aviso ${gris("· tbsp/tsp as warnings")}
      --formato   --format      texto | json | github ${gris("(github por defecto en Actions)")}
      --avisos-como-errores  --warnings-as-errors
  ${negrita("arregla")}  fix [rutas]          corrige unidades y °F, propone el resto ${gris("· fix units, suggest the rest")}
      --prueba    --dry-run     enseña sin escribir ${gris("· show, don't write")}
  ${negrita("escala")}   scale <receta> <n>   cambia las raciones ${gris("· scale servings")}
  ${negrita("compra")}   shop <receta[:n]>…   lista de la compra ${gris("· shopping list")}
  ${negrita("exporta")}  export <receta>      --a, --to  jsonld | cooklang | json
  ${negrita("nueva")}    new <archivo.md>     receta desde la plantilla, --en en inglés ${gris("· new recipe")}
  ${negrita("web")}      [rutas]              web estática ${gris("· static site")}
      --salida --output -o <dir>   --url <url>   --repo <usuario/repo>   --rama --branch <rama>   --formulario-receta <url>   --formulario-cocinado <url>
  ${negrita("indice")}   index <README.md>    tabla de recetas entre <!-- recetas:inicio --> y <!-- recetas:fin -->

  -h --help   -v --version   ${gris("https://github.com/alex00010/quecocino")}`;

class ErrorDeUso extends Error {}

/** parseArgs con mensajes propios: un error de opciones es de uso (código 2), no un fallo de las recetas. */
function opciones<T extends NonNullable<ParseArgsConfig["options"]>>(args: string[], options: T) {
  try {
    return parseArgs({ args, options, allowPositionals: true, strict: true });
  } catch (e) {
    const opcion = /'([^']+)'/.exec((e as Error).message)?.[1];
    throw new ErrorDeUso(opcion ? `Opción desconocida · unknown option: ${opcion}` : (e as Error).message);
  }
}

/** «1 receta», «2 recetas»; «1 recipe», «2 recipes». */
function contar(n: number, idioma: Idioma, es: [string, string], en: [string, string]): string {
  const [uno, varios] = idioma === "en" ? en : es;
  return `${n} ${n === 1 ? uno : varios}`;
}

/** La interfaz habla inglés si todas las recetas están en inglés. */
const idiomaDe = (recetas: Receta[]): Idioma => (recetas.length && recetas.every((r) => r.idioma === "en") ? "en" : "es");

function escaparGithub(t: string, propiedad = false): string {
  let s = t.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  if (propiedad) s = s.replace(/:/g, "%3A").replace(/,/g, "%2C");
  return s;
}

function comprobarRutas(rutas: string[]) {
  for (const r of rutas) if (!existsSync(r)) throw new ErrorDeUso(`No existe · not found: ${r}`);
}

function cmdLint(args: string[]): number {
  const { values, positionals } = opciones(args, {
    estricto: { type: "boolean" },
    strict: { type: "boolean" },
    permisivo: { type: "boolean" },
    lenient: { type: "boolean" },
    formato: { type: "string" },
    format: { type: "string" },
    "avisos-como-errores": { type: "boolean" },
    "warnings-as-errors": { type: "boolean" },
  });
  const rutas = positionals.length ? positionals : ["recetas"];
  comprobarRutas(rutas);
  const recetas = leerRecetas(rutas);
  if (!recetas.length) {
    console.error(amarillo("No hay recetas .md en esas rutas · no .md recipes found."));
    return 0;
  }
  const op = { estricto: values.estricto || values.strict, permisivo: values.permisivo || values.lenient };
  const coleccion = lintColeccion(recetas);
  const resultados = recetas.map((r) => ({ receta: r, problemas: [...(coleccion.get(r.ruta) ?? []), ...lint(r, op)] }));
  const errores = resultados.reduce((n, x) => n + x.problemas.filter((p) => p.gravedad === "error").length, 0);
  const avisos = resultados.reduce((n, x) => n + x.problemas.filter((p) => p.gravedad === "aviso").length, 0);
  const formato = (values.formato ?? values.format ?? (process.env.GITHUB_ACTIONS === "true" ? "github" : "texto")).replace(/^text$/, "texto");
  if (!["texto", "json", "github"].includes(formato)) throw new ErrorDeUso(`--formato: texto, json o github (no «${formato}»)`);
  const idioma = idiomaDe(recetas);

  if (formato === "json") {
    console.log(JSON.stringify(resultados.map((x) => ({ archivo: x.receta.ruta, idioma: x.receta.idioma, problemas: x.problemas })), null, 2));
  } else {
    for (const { receta, problemas } of resultados) {
      if (!problemas.length) continue;
      console.log(`\n${negrita(receta.ruta)}`);
      for (const p of problemas) {
        const en = receta.idioma === "en";
        const etiqueta = p.gravedad === "error" ? rojo("error") : amarillo(en ? "warning" : "aviso");
        console.log(`  ${gris(String(p.linea).padStart(3))}  ${etiqueta}  ${p.mensaje} ${gris(`[${p.regla}]`)}`);
        if (formato === "github") {
          const tipo = p.gravedad === "error" ? "error" : "warning";
          console.log(`::${tipo} file=${escaparGithub(receta.ruta, true)},line=${p.linea},title=${escaparGithub(`quecocino: ${p.regla}`, true)}::${escaparGithub(p.mensaje)}`);
        }
      }
    }
    const resumen = [
      contar(recetas.length, idioma, ["receta", "recetas"], ["recipe", "recipes"]),
      contar(errores, idioma, ["error", "errores"], ["error", "errors"]),
      contar(avisos, idioma, ["aviso", "avisos"], ["warning", "warnings"]),
    ].join(" · ");
    console.log(`\n${errores ? rojo("✗") : verde("✓")} ${resumen}`);
    if (formato === "github" && process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumenMarkdown(resultados, resumen, idioma));
    }
  }
  if (errores) return 1;
  if (avisos && (values["avisos-como-errores"] || values["warnings-as-errors"])) return 1;
  return 0;
}

function resumenMarkdown(resultados: { receta: Receta; problemas: Problema[] }[], resumen: string, idioma: Idioma): string {
  const en = idioma === "en";
  const out = [`## quecocino: ${resumen}`, ""];
  const conProblemas = resultados.filter((x) => x.problemas.length);
  if (!conProblemas.length) out.push(en ? "Every amount is exact. Thanks." : "Todas las cantidades son exactas. Gracias.", "");
  for (const { receta, problemas } of conProblemas) {
    out.push(`### \`${receta.ruta}\``, "", en ? "| Line | | What's wrong |" : "| Línea | | Qué pasa |", "|---:|---|---|");
    for (const p of problemas) {
      const tipo = p.gravedad === "error" ? "error" : en ? "warning" : "aviso";
      out.push(`| ${p.linea} | ${tipo} | ${p.mensaje.replace(/\|/g, "\\|")} |`);
    }
    out.push("");
  }
  return out.join("\n") + "\n";
}

function cmdArreglar(args: string[]): number {
  const { values, positionals } = opciones(args, { prueba: { type: "boolean" }, "dry-run": { type: "boolean" } });
  const rutas = positionals.length ? positionals : ["recetas"];
  comprobarRutas(rutas);
  const soloMirar = values.prueba || values["dry-run"];
  let cambios = 0;
  let sugerencias = 0;
  const idiomas: Idioma[] = [];
  for (const archivo of buscarArchivos(rutas)) {
    const texto = readFileSync(archivo, "utf8");
    const a = arreglar(texto, archivo);
    const en = leerReceta(texto, archivo).idioma === "en";
    idiomas.push(en ? "en" : "es");
    if (!a.cambios.length && !a.sugerencias.length) continue;
    console.log(`\n${negrita(archivo.split("\\").join("/"))}`);
    const hecho = soloMirar ? (en ? "would fix" : "cambiaría") : en ? "fixed" : "cambiado";
    const lineas = [
      ...a.cambios.map((x) => ({ linea: x.linea, texto: `${verde(hecho)}  ${x.despues.trim()}  ${gris(`(${x.nota})`)}` })),
      ...a.sugerencias.map((x) => ({ linea: x.linea, texto: `${amarillo(en ? "check" : "revisa")}  ${x.antes.trim()}  →  ${x.despues.trim()}  ${gris(`(${x.nota})`)}` })),
    ].sort((x, y) => x.linea - y.linea);
    for (const x of lineas) console.log(`  ${gris(String(x.linea).padStart(3))}  ${x.texto}`);
    cambios += a.cambios.length;
    sugerencias += a.sugerencias.length;
    if (a.cambios.length && !soloMirar) writeFileSync(archivo, a.texto);
  }
  const idioma: Idioma = idiomas.length && idiomas.every((i) => i === "en") ? "en" : "es";
  const hechos: [string, string] = soloMirar ? ["cambio posible", "cambios posibles"] : ["cambio hecho", "cambios hechos"];
  const hechosEn: [string, string] = soloMirar ? ["possible fix", "possible fixes"] : ["fix applied", "fixes applied"];
  console.log(
    `\n${contar(cambios, idioma, hechos, hechosEn)} · ${contar(sugerencias, idioma, ["propuesta para revisar a mano", "propuestas para revisar a mano"], ["suggestion to check by hand", "suggestions to check by hand"])}`,
  );
  return 0;
}

function leerUna(ruta: string): Receta {
  if (!existsSync(ruta)) throw new ErrorDeUso(`No existe · not found: ${ruta}`);
  return leerReceta(readFileSync(ruta, "utf8"), ruta);
}

function imprimirReceta(r: Receta) {
  const en = r.idioma === "en";
  console.log(negrita(`${r.meta.titulo} · ${r.meta.raciones} ${en ? (r.meta.raciones === 1 ? "serving" : "servings") : r.meta.raciones === 1 ? "ración" : "raciones"}`));
  for (const i of r.ingredientes) {
    const cantidad = Number.isNaN(i.cantidad) ? `${i.cantidadTexto} ${i.unidad}`.trim() : formatoCantidad(i, r.idioma);
    console.log(`  ${cantidad.padStart(9)}  ${i.nombre}`);
  }
}

function main(argv: string[]): number {
  const [orden, ...resto] = argv;
  if (resto.includes("--help") || resto.includes("-h")) {
    console.log(AYUDA());
    return 0;
  }
  try {
    switch (orden) {
      case "lint":
        return cmdLint(resto);
      case "arregla":
      case "arreglar":
      case "fix":
        return cmdArreglar(resto);
      case "escala":
      case "scale": {
        const [ruta, raciones] = resto;
        const n = Number((raciones ?? "").replace(",", "."));
        if (!ruta || !(n > 0)) throw new ErrorDeUso("Uso · usage: quecocino escala <receta.md> <raciones>");
        imprimirReceta(escalar(leerUna(ruta), n));
        return 0;
      }
      case "compra":
      case "shop": {
        if (!resto.length) throw new ErrorDeUso("Uso · usage: quecocino compra <receta.md[:raciones]>…");
        const pedidos = resto.map((a) => {
          const m = /^(.*?)(?::(\d+))?$/.exec(a)!;
          return { receta: leerUna(m[1]), raciones: m[2] ? Number(m[2]) : undefined };
        });
        const idioma = idiomaDe(pedidos.map((p) => p.receta));
        for (const l of listaCompra(pedidos)) {
          console.log(`  ${formatoCantidad(l, idioma).padStart(9)}  ${l.nombre}  ${gris(l.recetas.join(", "))}`);
        }
        return 0;
      }
      case "exporta":
      case "export": {
        const { values, positionals } = opciones(resto, { a: { type: "string" }, to: { type: "string" } });
        if (!positionals[0]) throw new ErrorDeUso("Uso · usage: quecocino exporta <receta.md> --a jsonld|cooklang|json");
        const r = leerUna(positionals[0]);
        const destino = values.a ?? values.to ?? "jsonld";
        if (destino === "cooklang") process.stdout.write(aCooklang(r));
        else if (destino === "json") console.log(JSON.stringify(aDatos(r), null, 2));
        else if (destino === "jsonld") console.log(JSON.stringify(aJsonLd(r), null, 2));
        else throw new ErrorDeUso(`--a: jsonld, cooklang o json (no «${destino}»)`);
        return 0;
      }
      case "nueva":
      case "new": {
        const { values, positionals } = opciones(resto, { en: { type: "boolean" } });
        const ruta = positionals[0];
        if (!ruta) throw new ErrorDeUso("Uso · usage: quecocino nueva recetas/es/mi-receta.md");
        if (existsSync(ruta)) throw new ErrorDeUso(`Ya existe · already exists: ${ruta}`);
        const en = values.en || /[\\/]en[\\/]/.test(ruta);
        mkdirSync(dirname(ruta), { recursive: true });
        writeFileSync(ruta, en ? PLANTILLA_EN : PLANTILLA_ES);
        console.log(verde(en ? `Created ${ruta}. Fill it in and run «quecocino lint ${ruta}».` : `Creada ${ruta}. Rellénala y pasa «quecocino lint ${ruta}».`));
        return 0;
      }
      case "web": {
        const { values, positionals } = opciones(resto, {
          salida: { type: "string" },
          output: { type: "string", short: "o" },
          url: { type: "string" },
          repo: { type: "string" },
          rama: { type: "string" },
          branch: { type: "string" },
          "formulario-receta": { type: "string" },
          "formulario-cocinado": { type: "string" },
        });
        const rutas = positionals.length ? positionals : ["recetas"];
        comprobarRutas(rutas);
        const todas = leerRecetas(rutas);
        // Solo se publican las recetas que pasan el linter.
        const recetas = todas.filter((r) => !lint(r).some((p) => p.gravedad === "error"));
        for (const r of todas) if (!recetas.includes(r)) console.error(amarillo(`Fuera de la web por errores del linter: ${r.ruta}`));
        const salida = values.salida ?? values.output ?? "_site";
        // Los formularios sin cuenta salen de recetas/formularios.json; --formulario-* manda sobre él.
        const formularios = leerFormularios(recetas);
        const n = construirWeb(recetas, { salida, url: values.url, repo: values.repo, rama: values.rama ?? values.branch ?? "main", ...formularios, ...(values["formulario-receta"] ? { formReceta: values["formulario-receta"] } : {}), ...(values["formulario-cocinado"] ? { formCocinado: values["formulario-cocinado"] } : {}) });
        console.log(verde(`Web en ${join(salida)} (${contar(n, "es", ["receta", "recetas"], ["recipe", "recipes"])}).`));
        return 0;
      }
      case "indice":
      case "index": {
        const [archivo, ...rutas] = resto;
        if (!archivo) throw new ErrorDeUso("Uso · usage: quecocino indice README.md [rutas…]");
        const texto = readFileSync(archivo, "utf8");
        const nuevo = conIndice(texto, leerRecetas(rutas.length ? rutas : ["recetas"]));
        if (nuevo === null) throw new ErrorDeUso(`${archivo} no tiene las marcas <!-- recetas:inicio --> y <!-- recetas:fin -->`);
        if (nuevo !== texto) writeFileSync(archivo, nuevo);
        console.log(nuevo === texto ? "El índice ya estaba al día." : verde(`Índice actualizado en ${archivo}.`));
        return 0;
      }
      case "--version":
      case "-v":
      case "version":
        console.log(VERSION);
        return 0;
      case undefined:
      case "--help":
      case "-h":
      case "ayuda":
      case "help":
        console.log(AYUDA());
        return 0;
      default:
        console.error(`${rojo(`Orden desconocida · unknown command: ${orden}`)}\n\n${AYUDA()}`);
        return 2;
    }
  } catch (e) {
    console.error(rojo((e as Error).message));
    return 2;
  }
}

process.exitCode = main(process.argv.slice(2));
