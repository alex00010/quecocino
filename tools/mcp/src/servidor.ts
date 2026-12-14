#!/usr/bin/env node
/**
 * Servidor MCP de quecocino (stdio).
 * Uso: npx -y quecocino-mcp            (recetas empaquetadas)
 *      npx -y quecocino-mcp --datos URL (recetas.json de la web publicada, más recientes)
 */
import { readFileSync } from "node:fs";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";
import { filtrar, menu, porSlug, queCocino, recetaMarkdown, resumen, revisar, sumarCompra, type RecetaDatos } from "./logica.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

async function cargar(): Promise<RecetaDatos[]> {
  const i = process.argv.indexOf("--datos");
  const origen = i !== -1 ? process.argv[i + 1] : process.env.QUECOCINO_DATOS;
  if (origen) {
    try {
      const texto = /^https?:/.test(origen) ? await (await fetch(origen)).text() : readFileSync(origen, "utf8");
      return JSON.parse(texto).recetas;
    } catch (e) {
      console.error(`quecocino-mcp: no se pudo leer ${origen} (${(e as Error).message}); uso las recetas empaquetadas.`);
    }
  }
  return JSON.parse(readFileSync(new URL("../datos/recetas.json", import.meta.url), "utf8")).recetas;
}

const recetas = await cargar();
const servidor = new McpServer({ name: "quecocino", version: VERSION });

type Respuesta = { content: { type: "text"; text: string }[]; isError?: boolean };
const json = (x: unknown): Respuesta => ({ content: [{ type: "text", text: JSON.stringify(x, null, 2) }] });
const texto = (t: string): Respuesta => ({ content: [{ type: "text", text: t }] });
/** Un error de datos (un alérgeno desconocido, un slug que no existe) vuelve al asistente como mensaje, no rompe el servidor. */
function intentar<A>(f: (a: A) => Promise<Respuesta>) {
  return async (a: A) => {
    try {
      return await f(a);
    } catch (e) {
      return { isError: true, content: [{ type: "text" as const, text: (e as Error).message }] };
    }
  };
}
const noExiste = (slug: string) => new Error(`No existe la receta «${slug}». Usa buscar_recetas para ver los slugs.`);
const ALERGENOS = "gluten, crustaceos, huevo, pescado, cacahuete, soja, lacteos, frutos-cascara, apio, mostaza, sesamo, sulfitos, altramuces, moluscos";

servidor.registerTool(
  "buscar_recetas",
  {
    title: "Buscar recetas",
    description:
      "Busca en el recetario ¿Qué cocino?: recetas de España y Latinoamérica con cantidades exactas (g, ml, minutos, °C), en español y algunas en inglés. " +
      "Filtra por texto, ingredientes que debe llevar o no, alérgenos, tiempo y dieta. Devuelve resúmenes con su slug para pedir la receta entera.",
    inputSchema: z.object({
      texto: z.string().optional().describe("Palabras: nombre, región, país, etiqueta… («gallega», «tapa», «verano»)"),
      ingredientes: z.array(z.string()).optional().describe("Ingredientes que debe llevar («garbanzos», «huevo»)"),
      sin_ingredientes: z.array(z.string()).optional().describe("Ingredientes que no debe llevar"),
      sin_alergenos: z.array(z.string()).optional().describe(`Alérgenos a evitar: ${ALERGENOS}`),
      max_minutos: z.number().int().positive().optional().describe("Tiempo máximo en la cocina (preparación + cocción), en minutos"),
      vegetariana: z.boolean().optional(),
      vegana: z.boolean().optional(),
      categoria: z
        .string()
        .optional()
        .describe(
          "Una de: entrantes y tapas, ensaladas, sopas y cremas, arroces y pastas, legumbres, verduras, huevos, pescados y mariscos, carnes, panes y masas, salsas, postres y dulces, desayunos, bebidas, conservas (en inglés: starters and tapas, soups, rice and pasta, eggs, fish and seafood, sauces, bread and dough…)",
        ),
      pais: z.string().optional(),
      solo_probadas: z.boolean().optional().describe("Solo recetas que alguien ha cocinado con esas cantidades"),
      idioma: z.enum(["es", "en"]).optional().describe("Solo recetas en ese idioma"),
      limite: z.number().int().min(1).max(50).optional().describe("Máximo de resultados (10 por defecto)"),
    }),
  },
  intentar(async (args) => {
    const r = filtrar(recetas, args);
    return json({ total: r.length, recetas: r.slice(0, args.limite ?? 10).map(resumen) });
  }),
);

servidor.registerTool(
  "receta",
  {
    title: "Receta completa",
    description: "Devuelve una receta completa en Markdown, escalada al número de raciones que pidas (las cantidades fijas no cambian).",
    inputSchema: z.object({
      slug: z.string().describe("Slug de la receta (lo da buscar_recetas), p. ej. «tortilla-de-patatas»"),
      idioma: z.enum(["es", "en"]).optional().describe("Idioma si existe en los dos (es por defecto)"),
      raciones: z.number().int().min(1).max(100).optional(),
    }),
  },
  intentar(async ({ slug, raciones, idioma }) => {
    const r = porSlug(recetas, slug, idioma);
    if (!r) throw noExiste(slug);
    return texto(recetaMarkdown(r, raciones));
  }),
);

servidor.registerTool(
  "que_cocino",
  {
    title: "¿Qué cocino con lo que tengo?",
    description:
      "Dada tu despensa, ordena las recetas por lo poco que te falta. Sal, agua, aceite, azúcar y pimienta se dan por hechos. " +
      "Si ninguna se hace con 3 cosas más, devuelve las que más aprovechan lo que tienes, con un aviso.",
    inputSchema: z.object({
      despensa: z.array(z.string()).min(1).describe("Lo que tienes («garbanzos», «espinacas», «huevos»…)"),
      max_faltan: z.number().int().min(0).max(10).optional().describe("Máximo de ingredientes que te pueden faltar (3 por defecto)"),
      sin_alergenos: z.array(z.string()).optional().describe(`Alérgenos a evitar: ${ALERGENOS}`),
      limite: z.number().int().min(1).max(30).optional(),
    }),
  },
  intentar(async ({ despensa, max_faltan, sin_alergenos, limite }) => {
    const base = filtrar(recetas, { sin_alergenos });
    const sugerencias = queCocino(base, despensa, max_faltan ?? 3);
    if (sugerencias.length || max_faltan !== undefined) return json({ sugerencias: sugerencias.slice(0, limite ?? 10) });
    // Con dos o tres cosas en la despensa casi siempre falta algo más: mejor las que más aprovechan lo que hay que nada.
    const parciales = queCocino(base, despensa, Infinity).sort((a, b) => b.tienes.length - a.tienes.length || a.te_falta.length - b.te_falta.length);
    return json({
      aviso: "Ninguna receta se hace con lo que tienes y 3 cosas más. Estas son las que más lo aprovechan.",
      sugerencias: parciales.slice(0, limite ?? 5),
    });
  }),
);

servidor.registerTool(
  "lista_compra",
  {
    title: "Lista de la compra",
    description:
      "Suma los ingredientes de varias recetas, cada una con sus raciones, en una lista de la compra. Junta nombres equivalentes («azúcar blanco» y «azúcar») y redondea hacia arriba lo que se cuenta (4,5 huevos son 5).",
    inputSchema: z.object({
      recetas: z
        .array(z.object({ slug: z.string(), raciones: z.number().int().min(1).max(100).optional(), idioma: z.enum(["es", "en"]).optional() }))
        .min(1),
    }),
  },
  intentar(async ({ recetas: pedidos }) => {
    const lista = sumarCompra(recetas, pedidos);
    return json({ lista: lista.map((l) => ({ ingrediente: l.nombre, cantidad: l.cantidad, unidad: l.unidad, texto: l.texto, recetas: l.recetas })) });
  }),
);

servidor.registerTool(
  "menu",
  {
    title: "Menú de varios días",
    description: "Propone un menú de N días con platos variados (sin postres ni salsas) y la lista de la compra sumada para las personas indicadas.",
    inputSchema: z.object({
      dias: z.number().int().min(1).max(14),
      personas: z.number().int().min(1).max(20),
      sin_alergenos: z.array(z.string()).optional().describe(`Alérgenos a evitar: ${ALERGENOS}`),
      sin_ingredientes: z.array(z.string()).optional(),
      vegetariana: z.boolean().optional(),
      max_minutos: z.number().int().positive().optional(),
    }),
  },
  intentar(async ({ dias, personas, ...filtro }) => {
    const platos = menu(recetas, dias, filtro);
    const lista = sumarCompra(recetas, platos.map((p) => ({ slug: p.slug, raciones: personas })));
    return json({
      menu: platos.map((p, n) => ({ dia: n + 1, slug: p.slug, titulo: p.titulo, minutos_en_cocina: p.tiempo.activo })),
      lista_compra: lista.map((l) => l.texto),
      aviso: platos.length < dias ? `Solo hay ${platos.length} platos que cumplen los filtros.` : undefined,
    });
  }),
);

servidor.registerTool(
  "revisar_receta",
  {
    title: "Revisar una receta",
    description:
      "Pasa el linter de quecocino a una receta en Markdown (bloque YAML entre ---, tabla «| Cantidad | Unidad | Ingrediente |» y pasos numerados). " +
      "Señala «al gusto», cantidades sin unidad, pasos sin minutos, hornos sin °C, °F y dietas mal etiquetadas. Devuelve los problemas, " +
      "lo que se arregla solo (unidades, °F) con el texto ya corregido y propuestas que hay que comprobar (una pizca → 1 g).",
    inputSchema: z.object({
      markdown: z.string().min(1).describe("La receta completa en Markdown, con el bloque --- del principio"),
      idioma: z.enum(["es", "en"]).optional().describe("Solo si no se deduce de las claves (titulo/title) y los encabezados"),
    }),
  },
  intentar(async ({ markdown, idioma }) => json(revisar(markdown, idioma))),
);

servidor.registerResource(
  "receta",
  new ResourceTemplate("receta://{slug}", {
    list: async () => ({
      resources: recetas
        .filter((r) => r.idioma === "es" || !recetas.some((x) => x.slug === r.slug && x.idioma === "es"))
        .map((r) => ({ uri: `receta://${r.slug}`, name: r.titulo, mimeType: "text/markdown" })),
    }),
  }),
  { title: "Receta", description: "Receta de ¿Qué cocino? en Markdown", mimeType: "text/markdown" },
  async (uri, { slug }) => {
    const r = porSlug(recetas, String(slug));
    return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: r ? recetaMarkdown(r) : `No existe «${slug}».` }] };
  },
);

await servidor.connect(new StdioServerTransport());
console.error(`quecocino-mcp ${VERSION}: ${recetas.length} recetas listas.`);
