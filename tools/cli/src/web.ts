import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { alergenosReceta, nombreAlergeno } from "./alergenos.js";
import { aCooklang } from "./cooklang.js";
import { formatoCantidad } from "./escala.js";
import { aDatos, aJsonLd } from "./exportar.js";
import { PLANTILLA_EN, PLANTILLA_ES } from "./plantilla.js";
import { notasSeguridad } from "./seguridad.js";
import type { Idioma, Ingrediente, Receta, Unidad } from "./tipos.js";
import { origenTexto } from "./origen.js";
import { CATEGORIAS_EN, CATEGORIAS_ES } from "./vocabulario.js";

export { origenTexto };

export interface OpcionesWeb {
  salida: string;
  /** URL pública de la web (para JSON-LD, sitemap y enlaces canónicos). */
  url?: string;
  /** «usuario/repo» en GitHub, para los enlaces de editar y aportar. */
  repo?: string;
  rama: string;
  /** Formulario sin cuenta (Tally o similar) para mandar una receta nueva. Si falta, se usa el de GitHub. */
  formReceta?: string;
  /** Formulario sin cuenta para contar cómo salió una receta. Si falta, se usa el de GitHub. */
  formCocinado?: string;
  /** Los mismos formularios en inglés, para las páginas en inglés. Si faltan, se usan los de arriba. */
  formRecetaEn?: string;
  formCocinadoEn?: string;
}

/** El formulario sin cuenta de cada idioma. */
function formReceta(op: OpcionesWeb, idioma: Idioma): string | undefined {
  return (idioma === "en" && op.formRecetaEn) || op.formReceta;
}
function formCocinado(op: OpcionesWeb, idioma: Idioma): string | undefined {
  return (idioma === "en" && op.formCocinadoEn) || op.formCocinado;
}

const AQUI = dirname(fileURLToPath(import.meta.url));
const ACTIVOS = join(AQUI, "..", "web");

export function esc(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Markdown en línea mínimo y seguro: negrita, cursiva, código y enlaces http(s). */
export function enLinea(t: string): string {
  // Los enlaces se apartan primero para que la cursiva no entre en sus URL.
  const enlaces: string[] = [];
  const conHuecos = esc(t).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s"]+)\)/g, (_: string, texto: string, url: string) => {
    enlaces.push('<a href="' + url + '" rel="nofollow noopener">' + texto + "</a>");
    return "\u0000" + (enlaces.length - 1) + "\u0000";
  });
  return conHuecos
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
    .replace(/\u0000(\d+)\u0000/g, (_: string, n: string) => enlaces[Number(n)]);
}

/** Párrafos y listas sencillas. */
export function bloque(t: string): string {
  if (!t.trim()) return "";
  const out: string[] = [];
  let lista: string[] = [];
  const cerrar = () => {
    if (lista.length) out.push(`<ul>${lista.map((l) => `<li>${enLinea(l)}</li>`).join("")}</ul>`);
    lista = [];
  };
  for (const p of t.split(/\n{2,}/)) {
    let parrafo: string[] = [];
    const cerrarParrafo = () => {
      if (parrafo.length) out.push("<p>" + enLinea(parrafo.join(" ")) + "</p>");
      parrafo = [];
    };
    for (const linea of p.split("\n")) {
      const m = /^\s*[-*]\s+(.*)$/.exec(linea);
      if (m) {
        cerrarParrafo();
        lista.push(m[1]);
      } else if (linea.trim()) {
        if (lista.length && /^\s+\S/.test(linea)) lista[lista.length - 1] += " " + linea.trim();
        else {
          cerrar();
          parrafo.push(linea.trim());
        }
      }
    }
    cerrarParrafo();
    cerrar();
  }
  return out.join("\n");
}

/** Nombre con el que se conoce cada web, para no enseñar dominios pelados en «Contrastada con». */
const NOMBRES_WEB: Record<string, string> = {
  "directoalpaladar.com": "Directo al Paladar",
  "abc.es": "ABC",
  "hogarmania.com": "Hogarmanía",
  "consumer.es": "Consumer",
  "excelsior.com.mx": "Excélsior",
  "spain.info": "Spain.info",
  "hola.com": "¡Hola!",
  "okdiario.com": "OKDIARIO",
  "rickbayless.com": "Rick Bayless",
  "infobae.com": "Infobae",
  "diariouno.com.ar": "Diario UNO",
  "diariodecuyo.com.ar": "Diario de Cuyo",
  "grupoanimal.mx": "Animal Gourmet",
  "univision.com": "Univision",
  "sbs.com.au": "SBS Food",
  "maricruzavalos.com": "Maricruz Ávalos",
  "elespanol.com": "El Español",
  "americastestkitchen.com": "America's Test Kitchen",
  "airedesantafe.com.ar": "Aire de Santa Fe",
  "webosfritos.es": "Webos Fritos",
  "theobjective.com": "The Objective",
  "asturias.com": "Asturias.com",
  "es.wikipedia.org": "Wikipedia",
  "en.wikipedia.org": "Wikipedia",
  "realacademiadegastronomia.com": "Real Academia de Gastronomía",
  "patijinich.com": "Pati Jinich",
  "elcomercio.pe": "El Comercio",
  "lanacion.com.ar": "La Nación",
  "eluniversal.com.mx": "El Universal",
  "ocu.org": "OCU",
  "mexicodesconocido.com.mx": "México Desconocido",
  "paulinacocina.net": "Paulina Cocina",
  "elcocinerocasero.com": "El Cocinero Casero",
  "seriouseats.com": "Serious Eats",
  "bbcgoodfood.com": "BBC Good Food",
};

/** Títulos de las fuentes (`recetas/fuentes.json`, URL → título), para enseñar el nombre del artículo y no la URL. */
let titulosFuentes: Record<string, string> = {};

/** Quita del título el nombre de la web que muchas páginas le pegan al final («… | Consumer», «… - De Rechupete»). */
function limpiarTitulo(t: string): string {
  let x = t.replace(/\s+/g, " ").trim();
  for (let i = 0; i < 2; i++) x = x.replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/u, "").trim();
  x = x.replace(/^Receta:\s*/i, "");
  if (x === x.toLocaleUpperCase() && /\p{L}{4}/u.test(x)) x = x[0] + x.slice(1).toLocaleLowerCase();
  if (x.length > 90) x = x.slice(0, 88).replace(/[\s,:;.]+\S*$/u, "") + "…";
  return x;
}

/** «Directo al Paladar · Tortilla de patatas con cebolla»: el nombre de la web y, si se conoce, el título del artículo. */
/** En la tarjeta caben dos líneas: un nombre largo pierde la aclaración final entre paréntesis (la receta la conserva). */
export function tituloTarjeta(t: string): string {
  return t.length > 34 ? t.replace(/\s*\([^)]*\)\s*$/, "") : t;
}

export function etiquetaReferencia(u: string, titulo: string | undefined = titulosFuentes[u]): string {
  let host: string;
  try {
    host = new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
  const web = NOMBRES_WEB[host] ?? host;
  const t = titulo ? limpiarTitulo(titulo) : "";
  return t ? `${web} · ${t}` : web;
}

/** Lo que va justo después de una cifra y la convierte en un peso por pieza o por ración, que no escala. */
const POR_PIEZA_DESPUES =
  /^[^.;:]{0,25}?\b(cada|para\s+\d+\b|for\s+\d+\b|por\s+(raci[oó]n|persona|rebanada|disco|cuenco|cazuelita|tortilla|alfajor|empanada|tanda|bola|unidad|pieza|kilo|kg|litro)|each|per)\b/i;
/** Lo que va justo antes y la convierte en el tamaño de una pieza o de un recipiente. */
const POR_PIEZA_ANTES =
  /\b(bolas?|discos?|porci[oó]n(es)?|rebanadas?|trozos?|tiras?|piezas?|filetes?|unidades?|balls?|pieces?)\s+de\s+(unos\s+|unas\s+)?$|\b(olla|cazuela|cazo|bol|molde|tarro|jarra|sart[eé]n|fuente|recipiente|pot|pan|jar|bowl)(\s+[\p{L}-]+){0,2}\s+de\s+$/iu;

/**
 * Marca las cantidades escritas en el texto («añade 4 g de sal») para que el escalador de la web las cambie también.
 * No marca los pesos por pieza o por ración («bolas de 30 g», «375 ml por ración»), los recipientes
 * («cazuela de 3 l») ni las cifras que coinciden con un ingrediente que no escala (`fijos`).
 * Las cantidades marcadas se muestran en su forma legible: «1500 ml» → «1,5 l».
 */
export function cantidadesVivas(html: string, fijos: { cantidad: number; unidad: string }[] = [], idioma: Idioma = "es"): string {
  const base = (v: number, u: string) => (u === "kg" || u === "l" ? v * 1000 : v);
  const fijosBase = fijos.map((f) => base(f.cantidad, f.unidad));
  return html.replace(
    /(?<![\d.,])(\d+(?:[.,]\d+)?)\s?(kg|g|ml|l)(?![\p{L}\d])/gu,
    (todo: string, n: string, u: string, pos: number, entero: string) => {
      const valor = Number(n.replace(",", "."));
      if (!Number.isFinite(valor)) return todo;
      const antes = entero.slice(Math.max(0, pos - 60), pos).replace(/<[^>]*>/g, "");
      const despues = entero.slice(pos + todo.length, pos + todo.length + 60).replace(/<[^>]*>/g, "");
      if (POR_PIEZA_DESPUES.test(despues) || POR_PIEZA_ANTES.test(antes)) return todo;
      if (fijosBase.includes(base(valor, u))) return todo;
      // Se muestra ya en su forma legible («1,5 l» en vez de «1500 ml»), igual que al escalar.
      return `<span class="q" data-q="${valor}" data-u="${u}">${formatoCantidad({ cantidad: valor, unidad: u as Unidad }, idioma)}</span>`;
    },
  );
}

// ---------------------------------------------------------------- Textos de la interfaz

const NIVELES = {
  es: ["muy fácil", "fácil", "media", "difícil", "muy difícil"],
  en: ["very easy", "easy", "medium", "hard", "very hard"],
};

const TEXTOS = {
  es: {
    marca: "¿Qué cocino?",
    recetas: "Recetas",
    compra: "Lista de la compra",
    compraCorto: "Compra",
    aportar: "Añadir receta",
    aportarCorto: "Añadir",
    nombreIdioma: "Español",
    saltar: "Saltar al contenido",
    preparacion: "Preparación",
    coccion: "Cocción",
    reposo: "Reposo",
    dificultad: "Dificultad",
    nivel: (d: number) => NIVELES.es[d - 1] ?? "",
    origen: "Origen",
    espera: (t: string) => `+ ${t} de espera`,
    raciones: "Raciones",
    menos: "Menos raciones",
    mas: "Más raciones",
    ingredientes: "Ingredientes",
    pasos: "Pasos",
    utensilios: "Utensilios",
    alergenos: "Alérgenos",
    seguridad: "Seguridad",
    notas: "Notas",
    fijo: "no cambia con las raciones",
    notaEscala:
      "Cantidades recalculadas, también las de los pasos (subrayadas). No cambian los tiempos, las temperaturas, el número de piezas ni el peso de cada pieza. Con mucha más comida puede hacer falta un recipiente más grande.",
    anadirCompra: "Añadir a la lista de la compra",
    modoCocina: "Modo cocina",
    compartir: "Compartir",
    imprimir: "Imprimir",
    notaCocina:
      "La pantalla no se apaga mientras cocinas. Toca un ingrediente o el número de un paso para tacharlo. Con teclado: flechas para cambiar de paso, espacio para tacharlo, T para su temporizador y Esc para salir.",
    anterior: "Anterior",
    siguiente: "Siguiente",
    pasoHecho: (n: number) => `Paso ${n}: marcar como hecho`,
    temporizador: (t: string) => `Temporizador de ${t}`,
    contrastada: (n: number) => `Contrastada con ${n} recetas publicadas`,
    sinProbar: "Por probar",
    sinProbarTitulo: "¿La cocinas tú primero?",
    probadaPor: (n: number) => `Probada por ${n} ${n === 1 ? "persona" : "personas"}`,
    pruebaSin: (n: number) =>
      `Todavía nadie la ha cocinado con estas cantidades exactas.${n ? ` Están comparadas con ${n} recetas publicadas, pero eso no sustituye a hacerla.` : ""} Si la cocinas, cuéntanos cómo salió: es un clic, y si quieres tu nombre quedará en la receta.`,
    pruebaCon: "La han cocinado con estas cantidades exactas:",
    botonTest: "La he cocinado",
    botonTestOtro: "Yo también la he cocinado",
    comoTest: "Te lleva a un formulario corto: cómo salió y, si quieres, qué cambiarías.",
    contrastadaCon: "Contrastada con",
    contrastadaNota:
      "Cantidades, tiempos y temperaturas comparados con estas recetas publicadas. El texto es propio. Que coincidan no sustituye a cocinarla: para eso hace falta que alguien la pruebe.",
    apps: (cook: string, json: string) =>
      `¿Usas una app de recetas? Mealie y Tandoor la importan pegando la dirección de esta página. También se puede descargar para <a href="${cook}" download>Cooklang</a> o en <a href="${json}" download>JSON</a>.`,
    editar: "¿Ves un error? Corrígelo en GitHub",
    avisarError: "¿Ves un error? Avísanos",
    dialogoTitulo: "Cuenta cómo te salió",
    dialogoTexto:
      "Se abre un formulario corto en GitHub, la web donde se guarda el recetario. Necesitas una cuenta gratuita. Cuando lo revisemos, tu nombre aparecerá en la receta como persona que la ha probado.",
    dialogoMal: "Si algo no salió bien, cuéntalo también: así se corrigen las cantidades.",
    dialogoTextoForm:
      "Se abre un formulario corto: basta con elegir cómo salió. Si quieres, cuenta qué cambiarías y deja tu nombre para salir en la receta. No hace falta registrarse.",
    dialogoElegir: "¿Qué receta has cocinado?",
    dialogoElige: "Elige la receta",
    dialogoBusca: "Escribe: paella, tortilla, lentejas…",
    dialogoFalta: "Escribe el nombre y elige la receta de la lista.",
    dialogoNada: "Ninguna receta se llama así.",
    contarlo: "Contarlo",
    cerrar: "Cerrar",
    ahoraNo: "Ahora no",
    sabesGithub: "¿Sabes usar GitHub?",
    anadeTuNombre: "Añade tu nombre tú mismo",
    tituloIssue: (t: string) => `La he cocinado: ${t}`,
    por: "Escrita por",
    inspirada: "inspirada en",
    pie: (repo: string) =>
      `Las recetas son de todos: cópialas, imprímelas y compártelas sin pedir permiso (dominio público, <a href="https://creativecommons.org/publicdomain/zero/1.0/deed.es">CC0</a>).${repo ? ` La web es de código abierto y está en <a href="${repo}">GitHub</a>.` : ""}`,
    pieNota: "Los alérgenos y los avisos de seguridad se marcan solos a partir de los ingredientes: son una ayuda, no un etiquetado oficial.",
  },
  en: {
    marca: "¿Qué cocino?",
    recetas: "Recipes",
    compra: "Shopping list",
    compraCorto: "List",
    aportar: "Add a recipe",
    aportarCorto: "Add",
    nombreIdioma: "English",
    saltar: "Skip to content",
    preparacion: "Prep",
    coccion: "Cook",
    reposo: "Rest",
    dificultad: "Difficulty",
    nivel: (d: number) => NIVELES.en[d - 1] ?? "",
    origen: "From",
    espera: (t: string) => `+ ${t} waiting`,
    raciones: "Servings",
    menos: "Fewer servings",
    mas: "More servings",
    ingredientes: "Ingredients",
    pasos: "Steps",
    utensilios: "Equipment",
    alergenos: "Allergens",
    seguridad: "Food safety",
    notas: "Notes",
    fijo: "doesn't change with the servings",
    notaEscala:
      "Quantities recalculated, including the ones in the steps (underlined). Times, temperatures, piece counts and the weight of each piece stay the same. With a lot more food you may need a bigger pot.",
    anadirCompra: "Add to shopping list",
    modoCocina: "Cooking mode",
    compartir: "Share",
    imprimir: "Print",
    notaCocina:
      "The screen stays on while you cook. Tap an ingredient or a step number to tick it off. Keyboard: arrows to move between steps, space to tick, T for its timer, Esc to leave.",
    anterior: "Previous",
    siguiente: "Next",
    pasoHecho: (n: number) => `Step ${n}: mark as done`,
    temporizador: (t: string) => `${t} timer`,
    contrastada: (n: number) => `Checked against ${n} published recipes`,
    sinProbar: "Not tried yet",
    sinProbarTitulo: "Will you be the first to cook it?",
    probadaPor: (n: number) => `Tried by ${n} ${n === 1 ? "person" : "people"}`,
    pruebaSin: (n: number) =>
      `Nobody has cooked it yet with these exact quantities.${n ? ` They are compared with ${n} published recipes, but that is no substitute for making it.` : ""} If you cook it, tell us how it went: it takes one click, and your name can go on the recipe.`,
    pruebaCon: "Cooked with these exact quantities by:",
    botonTest: "I cooked it",
    botonTestOtro: "I cooked it too",
    comoTest: "It takes you to a short form: how it went and, if you like, what you would change.",
    contrastadaCon: "Checked against",
    contrastadaNota:
      "Quantities, times and temperatures compared with these published recipes. The text is our own. Matching them is no substitute for cooking it: for that, someone has to try it.",
    apps: (cook: string, json: string) =>
      `Do you use a recipe app? Mealie and Tandoor import it if you paste the address of this page. You can also download it for <a href="${cook}" download>Cooklang</a> or as <a href="${json}" download>JSON</a>.`,
    editar: "Spotted a mistake? Fix it on GitHub",
    avisarError: "Spotted a mistake? Tell us",
    dialogoTitulo: "Tell us how it went",
    dialogoTexto:
      "A short form opens on GitHub, the site where the cookbook is kept. You need a free account. Once we have checked it, your name will appear on the recipe as someone who has tried it.",
    dialogoMal: "If something did not work, tell us too: that is how the quantities get corrected.",
    dialogoTextoForm:
      "A short form opens: just pick how it went. If you like, say what you would change and leave your name for the recipe. No sign-up needed.",
    dialogoElegir: "Which recipe did you cook?",
    dialogoElige: "Choose the recipe",
    dialogoBusca: "Type: paella, tortilla, guacamole…",
    dialogoFalta: "Type the name and pick the recipe from the list.",
    dialogoNada: "No recipe with that name.",
    contarlo: "Tell us",
    cerrar: "Close",
    ahoraNo: "Not now",
    sabesGithub: "Do you know GitHub?",
    anadeTuNombre: "Add your name yourself",
    tituloIssue: (t: string) => `I cooked it: ${t}`,
    por: "Written by",
    inspirada: "inspired by",
    pie: (repo: string) =>
      `The recipes belong to everyone: copy, print and share them without asking (public domain, <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>).${repo ? ` The site is open source and lives on <a href="${repo}">GitHub</a>.` : ""}`,
    pieNota: "Allergens and safety notes are flagged automatically from the ingredients: a help, not official labelling.",
  },
};
type Textos = (typeof TEXTOS)["es"];

/** Páginas fijas de cada idioma, relativas a la raíz de la web. */
const RUTAS: Record<Idioma, { indice: string; compra: string; aportar: string }> = {
  es: { indice: "index.html", compra: "compra.html", aportar: "aportar.html" },
  en: { indice: "en/index.html", compra: "en/shopping.html", aportar: "en/contribute.html" },
};

// ---------------------------------------------------------------- Iconos (trazo de 1,6 sobre 24 × 24)

const ICONOS: Record<string, string> = {
  bascula:
    '<path d="M3.5 4.5h17c-.6 2.5-4 4-8.5 4s-7.9-1.5-8.5-4z"/><path d="M12 8.5v2"/><path d="M6.8 10.5h10.4a1.5 1.5 0 0 1 1.45 1.1l2 7.2a1.5 1.5 0 0 1-1.45 1.9H4.8a1.5 1.5 0 0 1-1.45-1.9l2-7.2A1.5 1.5 0 0 1 6.8 10.5z"/><circle cx="12" cy="15.4" r="2.7"/><path d="M12 15.4l1.5-1.4"/>',
  reloj: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10"/><path d="M9.5 3.5h5"/><path d="M12 3.5v3"/><path d="M18.5 6.5l1.2-1.2"/>',
  termometro: '<path d="M10 5a2 2 0 0 1 4 0v8.6a4 4 0 1 1-4 0z"/><path d="M12 10.5v6"/>',
  dado:
    '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="8.6" cy="8.6" r=".6"/><circle cx="15.4" cy="8.6" r=".6"/><circle cx="12" cy="12" r=".6"/><circle cx="8.6" cy="15.4" r=".6"/><circle cx="15.4" cy="15.4" r=".6"/>',
  lapiz: '<path d="M4.5 19.5l.9-3.9L15.6 5.4a1.9 1.9 0 0 1 2.7 0l.3.3a1.9 1.9 0 0 1 0 2.7L8.4 18.6z"/><path d="M13.8 7.2l3 3"/>',
  olla: '<path d="M4.5 10.5h15v5.5a3.5 3.5 0 0 1-3.5 3.5H8a3.5 3.5 0 0 1-3.5-3.5z"/><path d="M2.5 10.5h19"/><path d="M9.5 7.5c0-1.2 1-1.4 1-2.6M13.5 7.5c0-1.2 1-1.4 1-2.6"/>',
  enlace: '<path d="M10 14a3.8 3.8 0 0 0 5.4 0l3-3a3.8 3.8 0 0 0-5.4-5.4l-1 1"/><path d="M14 10a3.8 3.8 0 0 0-5.4 0l-3 3a3.8 3.8 0 0 0 5.4 5.4l1-1"/>',
  impresora: '<path d="M7 9V4.5h10V9"/><path d="M7 16.5H5.5a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3.5a2 2 0 0 1-2 2H17"/><path d="M7 13.5h10v6H7z"/>',
  bolsa: '<path d="M5.5 8.5h13l-1 10.6a1.6 1.6 0 0 1-1.6 1.4H8.1a1.6 1.6 0 0 1-1.6-1.4z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cerrar: '<path d="M7 7l10 10M17 7L7 17"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
};

export function icono(nombre: string, clase = "ic"): string {
  return `<svg class="${clase}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONOS[nombre] ?? ""}</svg>`;
}

// ---------------------------------------------------------------- Formatos

/** «45 min», «2 h», «1 h 35 min». Los ceros se ocultan donde se usa. */
export function minutos(m: number): string {
  const n = Math.max(0, Math.round(m));
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const r = n % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

function nivelDificultad(n: number): number {
  return Math.max(1, Math.min(5, Math.round(n || 1)));
}

/** «Fácil», «Media»…: con palabras; los puntos ●●○○○ no los entendía nadie. */
function dificultad(n: number, tx: Textos): string {
  return mayuscula(tx.nivel(nivelDificultad(n)));
}

export function mayuscula(t: string): string {
  return t ? t[0].toLocaleUpperCase() + t.slice(1) : t;
}

/** «vegana», «vegetariana» o nada. Una receta vegana también es vegetariana (el filtro lo tiene en cuenta). */
export function dieta(r: Receta): "vegana" | "vegetariana" | "" {
  const e = r.meta.etiquetas.map((x) => x.toLowerCase());
  if (e.includes("vegana") || e.includes("vegan")) return "vegana";
  if (e.includes("vegetariana") || e.includes("vegetarian")) return "vegetariana";
  return "";
}

function etiquetaVeg(r: Receta): string {
  const d = dieta(r);
  if (!d) return "";
  const en = r.idioma === "en";
  return `<span class="chip veg">${d === "vegana" ? (en ? "Vegan" : "Vegana") : en ? "Vegetarian" : "Vegetariana"}</span>`;
}

/** Categoría tal y como se guarda (minúsculas) y como se lee («Sopas y cremas»). */
function claveCategoria(c: string): string {
  return c.trim().toLowerCase().replace(/\s+/g, " ");
}
/** Dificultad de 1 a 5 en puntos, con la palabra al lado. */
function puntosDificultad(d: number, tx: Textos): string {
  const n = nivelDificultad(d);
  return `<span class="dif"><span class="puntos" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i${i <= n ? ' class="si"' : ""}></i>`).join("")}</span><span class="solo-lector">${tx.dificultad}: </span>${tx.nivel(n)}</span>`;
}

function ordenCategorias(idioma: Idioma): string[] {
  return idioma === "en" ? CATEGORIAS_EN : CATEGORIAS_ES;
}

function rutaReceta(r: Receta): string {
  return `${r.idioma === "en" ? "en" : "r"}/${r.slug}`;
}

// ---------------------------------------------------------------- Git: fechas y rutas dentro del repo

interface Repo {
  /** Carpeta raíz del repositorio git, si la hay. */
  raiz?: string;
  /** Fecha ISO del último commit de cada archivo (ruta absoluta), o de su mtime si no está en git. */
  fechas: Map<string, string>;
}

function raizGit(desde: string): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: desde, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || undefined;
  } catch {
    return undefined;
  }
}

function leerRepo(recetas: Receta[]): Repo {
  const fechas = new Map<string, string>();
  const archivos = recetas.map((r) => resolve(r.ruta)).filter((f) => existsSync(f));
  const raiz = archivos.length ? raizGit(dirname(archivos[0])) : undefined;
  if (raiz && archivos.length) {
    try {
      const rel = archivos.map((f) => relative(raiz, f).split(sep).join("/"));
      const log = execFileSync("git", ["log", "--format=\u0001%cI", "--name-only", "--", ...rel], {
        cwd: raiz,
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
      });
      for (const trozo of log.split("\u0001")) {
        const [fecha, ...nombres] = trozo.split("\n").map((l) => l.trim());
        if (!fecha) continue;
        for (const n of nombres) {
          const abs = resolve(raiz, n);
          if (n && !fechas.has(abs)) fechas.set(abs, fecha);
        }
      }
    } catch {
      /* sin git: se usa la fecha del archivo */
    }
  }
  for (const f of archivos) if (!fechas.has(f)) fechas.set(f, statSync(f).mtime.toISOString());
  return { raiz, fechas };
}

/** Ruta de la receta dentro del repositorio («recetas/es/x.md»), para los enlaces de editar. */
export function rutaEnRepo(ruta: string, raiz?: string): string {
  const abs = resolve(ruta);
  if (raiz && existsSync(abs)) {
    const rel = relative(raiz, abs).split(sep).join("/");
    if (!rel.startsWith("..")) return rel;
  }
  // Sin repositorio a mano: lo que va desde la carpeta «recetas/».
  const limpia = ruta.split(/[\\/]+/).filter((p) => p && p !== "." && p !== "..");
  const i = limpia.lastIndexOf("recetas");
  return (i >= 0 ? limpia.slice(i) : limpia).join("/");
}

function fechaReceta(r: Receta, repo: Repo): string | undefined {
  return repo.fechas.get(resolve(r.ruta));
}

// ---------------------------------------------------------------- Tarjetas SVG por receta

const FORMATOS: [string, number, number][] = [["16x9", 1600, 900], ["4x3", 1200, 900], ["1x1", 900, 900]];

function partirLineas(texto: string, maxCaracteres: number, maxLineas: number): string[] {
  const out: string[] = [];
  let linea = "";
  for (const palabra of texto.split(/\s+/)) {
    if ((linea + " " + palabra).trim().length > maxCaracteres && linea) {
      out.push(linea);
      linea = palabra;
    } else linea = (linea + " " + palabra).trim();
  }
  if (linea) out.push(linea);
  if (out.length > maxLineas) {
    out.length = maxLineas;
    out[maxLineas - 1] = out[maxLineas - 1].replace(/\s*\S*$/, "") + "…";
  }
  return out;
}

/** La marca en SVG: báscula + «¿Qué cocino?». `tam` es el cuerpo de letra. */
function marcaSvg(x: number, y: number, tam: number, colorTinta: string, colorIcono: string): string {
  const k = tam / 24;
  const fuente = `font-family="Georgia,'Times New Roman',serif" font-size="${tam}" font-weight="700" fill="${colorTinta}"`;
  return `<g transform="translate(${x} ${y - tam * 0.95}) scale(${k * 1.15})" fill="none" stroke="${colorIcono}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONOS.bascula}</g>
<text x="${x + tam * 1.5}" y="${y}" ${fuente}>¿Qué cocino?</text>`;
}

/** Tarjeta ilustrada sin foto: título, origen, tiempo e ingredientes con sus cantidades. */
export function tarjetaSvg(r: Receta, ancho: number, alto: number): string {
  const en = r.idioma === "en";
  const m = 70;
  const tamTitulo = ancho >= 1500 ? 96 : 84;
  const titulo = partirLineas(r.meta.titulo, Math.floor((ancho - 2 * m) / (tamTitulo * 0.5)), 2);
  const t = r.meta.tiempo;
  const activo = t.preparacion + t.coccion;
  const resto = [activo ? minutos(activo) : "", `${r.meta.raciones} ${en ? "servings" : "raciones"}`];
  const maxSub = Math.floor((ancho - 2 * m) / (36 * 0.47));
  let sub = [origenTexto(r.meta.region, r.meta.pais), ...resto].filter(Boolean).join("  ·  ");
  // En la tarjeta cuadrada no cabe todo: primero sobra la región.
  if (sub.length > maxSub) sub = [r.meta.pais ?? "", ...resto].filter(Boolean).join("  ·  ");
  const maxIng = alto >= 900 && ancho < 1000 ? 7 : 6;
  const maxNombre = Math.floor((ancho - 2 * m - 60) / (46 * 0.62 * 0.6)) - 10;
  const corta = (t: string) => (t.length > maxNombre ? t.slice(0, maxNombre - 1).trimEnd() + "…" : t);
  const ings = r.ingredientes.slice(0, maxIng).map((i) => formatoCantidad(i, r.idioma).padStart(7, " ") + "  " + corta(i.nombre.replace(/\(.*?\)/g, "").split(",")[0].trim()));
  if (r.ingredientes.length > maxIng) ings.push(`        ${en ? "and" : "y"} ${r.ingredientes.length - maxIng} ${en ? "more" : "más"}`);
  let y = m + tamTitulo;
  const lineasTitulo = titulo.map((l, n) => `<text x="${m}" y="${y + n * tamTitulo * 1.08}" class="t">${esc(l)}</text>`).join("");
  y += (titulo.length - 1) * tamTitulo * 1.08 + 64;
  const subtitulo = `<text x="${m}" y="${y}" class="s">${esc(sub)}</text>`;
  y += 50;
  const cajaAlto = alto - y - m - 50;
  const paso = Math.min(46, (cajaAlto - 40) / Math.max(1, ings.length));
  const lineasIng = ings.map((l, n) => `<text x="${m + 30}" y="${y + 52 + n * paso}" class="i">${esc(l)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}" viewBox="0 0 ${ancho} ${alto}">
<style>.t{font:700 ${tamTitulo}px Georgia,'Times New Roman',serif;fill:#2a2420}.s{font:400 36px Georgia,serif;fill:#6f655d}.i{font:400 ${Math.round(paso * 0.62)}px Menlo,Consolas,'DejaVu Sans Mono',monospace;fill:#f1ebe4;white-space:pre}</style>
<rect width="100%" height="100%" fill="#fbf7f0"/>
${lineasTitulo}${subtitulo}
<rect x="${m}" y="${y}" width="${ancho - 2 * m}" height="${cajaAlto}" rx="18" fill="#2a2420"/>
${lineasIng}
${marcaSvg(m, alto - m + 20, 34, "#2a2420", "#c2410c")}
<text x="${ancho - m}" y="${alto - m + 20}" class="s" text-anchor="end">${en ? "exact quantities" : "cantidades exactas"}</text>
</svg>
`;
}

// ---------------------------------------------------------------- Plantilla de página

interface Pagina {
  titulo: string;
  descripcion: string;
  cuerpo: string;
  raiz: string;
  idioma: Idioma;
  canonica?: string;
  cabeza?: string;
  /** Enlace relativo a la misma página en el otro idioma (o a su portada). */
  otroIdioma?: string;
  tipo?: "website" | "article";
  /** Clase del <body>. */
  clase?: string;
}

let versionActivos = "0";
let repoActual: Repo = { fechas: new Map() };

function marcaHtml(raiz: string, idioma: Idioma): string {
  return `<a class="marca" href="${raiz}${RUTAS[idioma].indice}">${icono("bascula", "ic logo")}<span>${TEXTOS[idioma].marca}</span></a>`;
}

/** «ES | EN»: el idioma actual sin enlace y el otro llevando a la misma página traducida (o a su portada). */
function selectorIdioma(idioma: Idioma, enlaceOtro: string): string {
  const otro: Idioma = idioma === "es" ? "en" : "es";
  const actual = `<span class="actual" aria-current="true" title="${TEXTOS[idioma].nombreIdioma}"><span aria-hidden="true">${idioma.toUpperCase()}</span><span class="solo-lector">${TEXTOS[idioma].nombreIdioma}</span></span>`;
  const enlace = `<a href="${enlaceOtro}" hreflang="${otro}" lang="${otro}" title="${TEXTOS[otro].nombreIdioma}"><span aria-hidden="true">${otro.toUpperCase()}</span><span class="solo-lector">${TEXTOS[otro].nombreIdioma}</span></a>`;
  const [a, b] = idioma === "es" ? [actual, enlace] : [enlace, actual];
  return `<span class="idiomas">${a}${b}</span>`;
}

function pagina(p: Pagina, op: OpcionesWeb): string {
  const tx = TEXTOS[p.idioma];
  const repo = op.repo ? `https://github.com/${op.repo}` : "";
  const otro: Idioma = p.idioma === "es" ? "en" : "es";
  const u = op.url?.replace(/\/$/, "");
  const lema = p.idioma === "en" ? "recipes with exact grams and minutes" : "recetas con los gramos y los minutos exactos";
  return `<!doctype html>
<html lang="${p.idioma}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.titulo)}</title>
<meta name="description" content="${esc(p.descripcion)}">
${p.canonica ? `<link rel="canonical" href="${esc(p.canonica)}">\n` : ""}<meta property="og:type" content="${p.tipo ?? "website"}">
<meta property="og:site_name" content="¿Qué cocino?">
<meta property="og:locale" content="${p.idioma === "en" ? "en_US" : "es_ES"}">
<meta property="og:title" content="${esc(p.titulo)}">
<meta property="og:description" content="${esc(p.descripcion)}">
${p.canonica ? `<meta property="og:url" content="${esc(p.canonica)}">\n` : ""}${u ? `<meta property="og:image" content="${esc(u)}/og.png">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="¿Qué cocino?: ${lema}">\n` : ""}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#fffaf2">
<link rel="icon" href="${p.raiz}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${p.raiz}icono-180.png">
<link rel="manifest" href="${p.raiz}manifest.webmanifest">
<link rel="stylesheet" href="${p.raiz}estilos.css?v=${versionActivos}">
${p.cabeza ?? ""}
</head>
<body${p.clase ? ` class="${p.clase}"` : ""}>
<a class="saltar" href="#contenido">${tx.saltar}</a>
<header class="barra">
  ${marcaHtml(p.raiz, p.idioma)}
  <nav aria-label="${p.idioma === "en" ? "Main" : "Principal"}">
    <a href="${p.raiz}${RUTAS[p.idioma].indice}">${tx.recetas}</a>
    <a href="${p.raiz}${RUTAS[p.idioma].compra}"><span class="ancho">${tx.compra}</span><span class="estrecho">${tx.compraCorto}</span><span class="contador" data-contador hidden></span></a>
    <a href="${p.raiz}${RUTAS[p.idioma].aportar}"><span class="ancho">${tx.aportar}</span><span class="estrecho">${tx.aportarCorto}</span></a>
  </nav>
  ${selectorIdioma(p.idioma, p.otroIdioma ?? p.raiz + RUTAS[otro].indice)}
</header>
<main id="contenido">
${p.cuerpo}
</main>
<div class="temporizadores" data-temporizadores aria-live="polite"></div>
<footer class="pie">
${repo ? `  <p><a class="boton claro" href="${repo}">${p.idioma === "en" ? "If you liked it, a star on GitHub really helps" : "Si te ha gustado, una estrella en GitHub ayuda mucho"}</a></p>\n` : ""}  <p>${tx.pie(repo)}</p>
  <p>${tx.pieNota}</p>
</footer>
<script type="module" src="${p.raiz}app.js?v=${versionActivos}"></script>
</body>
</html>
`;
}

// ---------------------------------------------------------------- Receta

let filaN = 0;
function filaIngrediente(i: Ingrediente, idioma: Idioma, fijos: Ingrediente[], tx: Textos): string {
  const n = ++filaN;
  const cant = Number.isNaN(i.cantidad) ? esc(i.cantidadTexto) : esc(formatoCantidad({ ...i, cantidad: i.cantidad }, idioma));
  const nombre = i.fijo ? enLinea(i.nombre) : cantidadesVivas(enLinea(i.nombre), fijos, idioma);
  return `<tr data-cantidad="${esc(String(i.cantidad))}" data-unidad="${esc(String(i.unidad))}" data-fijo="${i.fijo ? 1 : 0}"><td class="check"><input type="checkbox" aria-labelledby="c${n} n${n}"></td><td class="cant" id="c${n}">${cant}</td><td id="n${n}">${nombre}${i.fijo ? ` <small class="fijo">(${tx.fijo})</small>` : ""}</td></tr>`;
}

function enlaceEditar(r: Receta, op: OpcionesWeb): string {
  return op.repo ? `https://github.com/${op.repo}/edit/${op.rama}/${rutaEnRepo(r.ruta, repoActual.raiz)}` : "";
}

/** Formularios de GitHub (issue forms) en .github/ISSUE_TEMPLATE. */
export const FORMULARIO_COCINADO = "la-he-cocinado.yml";
export const FORMULARIO_NUEVA = "receta-nueva.yml";
export const FORMULARIO_BUSCADA = "receta-buscada.yml";

/**
 * Enlace que abre un formulario de GitHub con campos ya rellenos: `?template=archivo.yml&title=…&<id>=…`.
 * GitHub rellena por la URL los campos de texto (input y textarea) usando su `id`.
 */
export function enlaceFormulario(repo: string, plantilla: string, campos: Record<string, string> = {}): string {
  const q = [`template=${encodeURIComponent(plantilla)}`, ...Object.entries(campos).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)];
  return `https://github.com/${repo}/issues/new?${q.join("&")}`;
}

/** Añade parámetros a la dirección de un formulario sin cuenta (Tally los usa para rellenar campos ocultos). */
export function conParametros(url: string, campos: Record<string, string>): string {
  const q = Object.entries(campos).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  return q ? `${url}${url.includes("?") ? "&" : "?"}${q}` : url;
}

/** Lo que va en el campo «Receta» del formulario: el nombre y, entre paréntesis, el archivo (lo usa el workflow). */
export function valorReceta(r: Receta): string {
  return `${r.meta.titulo} (${rutaEnRepo(r.ruta, repoActual.raiz)})`;
}

/** «La he cocinado»: el formulario con la receta ya puesta, o vacío si no hay receta. */
export function enlaceCocinado(op: OpcionesWeb, r?: Receta, idioma: Idioma = r?.idioma ?? "es"): string {
  const form = formCocinado(op, idioma);
  if (form) return conParametros(form, r ? { receta: r.meta.titulo, archivo: rutaEnRepo(r.ruta, repoActual.raiz), idioma } : { idioma });
  if (!op.repo) return "";
  if (!r) return enlaceFormulario(op.repo, FORMULARIO_COCINADO);
  return enlaceFormulario(op.repo, FORMULARIO_COCINADO, { title: TEXTOS[idioma].tituloIssue(r.meta.titulo), receta: valorReceta(r) });
}

/**
 * Ventana «La he cocinado». Con `receta`, ya puesta; con `lista`, con un selector.
 * Sin JavaScript no se abre nunca: los botones son enlaces directos al formulario.
 */
function dialogoCocinado(idioma: Idioma, op: OpcionesWeb, que: { receta?: Receta; lista?: Receta[] }): string {
  if (!op.repo && !op.formCocinado) return "";
  const tx = TEXTOS[idioma];
  const r = que.receta;
  const selector = que.lista
    ? `<div class="campo"><label for="buscar-receta">${tx.dialogoElegir}</label>
      <input id="buscar-receta" type="search" autocomplete="off" placeholder="${tx.dialogoBusca}" data-buscar-receta role="combobox" aria-expanded="false" aria-controls="lista-recetas" aria-autocomplete="list">
      <ul id="lista-recetas" class="sugerencias" role="listbox" data-sugerencias data-nada="${esc(tx.dialogoNada)}" hidden></ul>
      <p class="aviso-elegir" data-aviso-elegir hidden>${tx.dialogoFalta}</p>
      <select id="elegir-receta" data-elegir-receta required hidden tabindex="-1" aria-hidden="true"><option value="">${tx.dialogoElige}</option>${que.lista
        .map((x) => `<option value="${esc(enlaceCocinado(op, x, idioma))}" data-editar="${esc(enlaceEditar(x, op))}" data-slug="${esc(x.slug)}">${esc(x.meta.titulo)}</option>`)
        .join("")}</select></div>`
    : "";
  return `
<dialog class="dialogo" data-dialogo-cocinado aria-labelledby="t-dialogo">
  <div class="dialogo-caja">
    <button type="button" class="dialogo-cerrar" data-cerrar aria-label="${tx.cerrar}">${icono("cerrar")}</button>
    <h2 id="t-dialogo">${tx.dialogoTitulo}</h2>
    ${r ? `<p class="dialogo-receta">${esc(r.meta.titulo)}</p>` : ""}
    ${selector}
    <p>${op.formCocinado ? tx.dialogoTextoForm : tx.dialogoTexto}</p>
    <p class="nota">${tx.dialogoMal}</p>
    <p class="botones"><a class="boton" data-contar href="${esc(enlaceCocinado(op, r, idioma))}">${tx.contarlo}</a> <button type="button" class="boton claro" data-cerrar>${tx.ahoraNo}</button></p>
    ${op.repo ? `<p class="nota dialogo-github"${r ? "" : " hidden"}>${tx.sabesGithub} <a data-editar-tu href="${r ? esc(enlaceEditar(r, op)) : ""}">${tx.anadeTuNombre}</a>.</p>` : ""}
  </div>
</dialog>`;
}

/** Estado de la receta bajo el título: «Contrastada con N recetas publicadas · Sin probar todavía» o «Probada por N personas». */
function estado(r: Receta, tx: Textos): string {
  const n = r.meta.cocinadaPor.length;
  const partes: string[] = [];
  if (r.meta.referencias.length) partes.push(`<a href="#contrastada">${tx.contrastada(r.meta.referencias.length)}</a>`);
  const texto = n ? tx.probadaPor(n) : tx.sinProbar;
  const enMedio = partes.length ? texto[0].toLocaleLowerCase() + texto.slice(1) : texto;
  partes.push(n ? `<a class="probada" href="#prueba">${icono("check")} ${enMedio}</a>` : `<a class="pendiente" href="#prueba">${enMedio}</a>`);
  return `<p class="estado">${partes.join('<span class="sep" aria-hidden="true"> · </span>')}</p>`;
}

function ficha(r: Receta, tx: Textos): string {
  const t = r.meta.tiempo;
  const filas: [string, string][] = [];
  if (t.preparacion) filas.push([tx.preparacion, minutos(t.preparacion)]);
  if (t.coccion) filas.push([tx.coccion, minutos(t.coccion)]);
  if (t.reposo) filas.push([tx.reposo, minutos(t.reposo)]);
  filas.push([tx.dificultad, dificultad(r.meta.dificultad, tx)]);
  const origen = origenTexto(r.meta.region, r.meta.pais);
  if (origen) filas.push([tx.origen, esc(origen)]);
  return `<dl class="ficha">${filas.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
}

function paginaReceta(r: Receta, op: OpcionesWeb, traduccion?: Receta): string {
  const tx = TEXTOS[r.idioma];
  const raiz = "../";
  const u = op.url?.replace(/\/$/, "");
  const url = u ? `${u}/${rutaReceta(r)}.html` : undefined;
  const fecha = fechaReceta(r, repoActual);
  const ld = aJsonLd(r, { url, imagenes: u ? FORMATOS.map(([f]) => `${u}/${rutaReceta(r)}-${f}.svg`) : undefined });
  if (fecha) ld.dateModified = fecha;
  const fijos = r.ingredientes.filter((i) => i.fijo);
  const grupos = new Map<string, Ingrediente[]>();
  for (const i of r.ingredientes) grupos.set(i.grupo ?? "", [...(grupos.get(i.grupo ?? "") ?? []), i]);
  filaN = 0;
  const tablas = [...grupos]
    .map(([g, ings]) => `${g ? `<h3>${enLinea(g)}</h3>` : ""}<table class="ingredientes"><tbody>${ings.map((i) => filaIngrediente(i, r.idioma, fijos, tx)).join("")}</tbody></table>`)
    .join("");
  const pasos = r.pasos
    .map((p, n) => {
      const chips = [
        ...[...new Set(p.duraciones ?? [])]
          .filter((d) => d > 0)
          .slice(0, 3)
          .map((d) => {
            const texto = d < 1 ? Math.round(d * 60) + " s" : minutos(Math.round(d));
            return `<button type="button" class="chip t" data-temporizador="${Math.round(d * 60)}" aria-label="${tx.temporizador(texto)}">${icono("reloj")}${esc(texto)}</button>`;
          }),
        ...p.temperaturas.map((t) => `<span class="chip c">${icono("termometro")}${t} °C</span>`),
      ].join("");
      return `<li id="paso-${n + 1}"><button type="button" class="num" aria-pressed="false" aria-label="${tx.pasoHecho(n + 1)}">${n + 1}</button><p>${cantidadesVivas(enLinea(p.texto), fijos, r.idioma)}</p>${chips ? `<div class="chips">${chips}</div>` : ""}</li>`;
    })
    .join("");
  const alergenos = alergenosReceta(r);
  const seguridad = notasSeguridad(r);
  const editar = enlaceEditar(r, op);
  const cocineros = r.meta.cocinadaPor;
  const pais = r.meta.pais;
  const indice = raiz + RUTAS[r.idioma].indice;
  const cat = claveCategoria(r.meta.categoria);
  const cuerpo = `
<article class="receta" data-slug="${esc(r.slug)}" data-idioma="${r.idioma}" data-raciones="${r.meta.raciones}" data-titulo="${esc(r.meta.titulo)}">
  <nav class="migas" aria-label="${r.idioma === "en" ? "Breadcrumb" : "Migas"}"><a href="${indice}">${tx.recetas}</a> / <a href="${indice}?categoria=${encodeURIComponent(cat)}">${esc(mayuscula(cat))}</a>${pais ? ` / <a href="${indice}?pais=${encodeURIComponent(pais)}">${esc(pais)}</a>` : ""}</nav>
  <h1>${esc(r.meta.titulo)}</h1>
  ${estado(r, tx)}
  ${ficha(r, tx)}
  <div class="entradilla">${bloque(r.descripcion)}</div>

  <div class="herramientas">
    <button type="button" class="boton" data-modo-cocina aria-pressed="false">${icono("olla")}<span>${tx.modoCocina}</span></button>
    <button type="button" class="boton claro" data-compartir>${icono("enlace")}<span>${tx.compartir}</span></button>
    <button type="button" class="boton claro" data-imprimir>${icono("impresora")}<span>${tx.imprimir}</span></button>
  </div>
  <p class="nota nota-cocina" data-modo-cocina-nota hidden>${tx.notaCocina}</p>

  <div class="columnas">
    <section class="col-ingredientes" aria-labelledby="t-ingredientes">
      <div class="cabeza-ingredientes">
        <h2 id="t-ingredientes">${tx.ingredientes}</h2>
        <div class="raciones" role="group" aria-label="${tx.raciones}">
          <span>${tx.raciones}</span>
          <button type="button" data-menos aria-label="${tx.menos}">−</button>
          <output data-raciones-valor aria-live="polite">${r.meta.raciones}</output>
          <button type="button" data-mas aria-label="${tx.mas}">+</button>
        </div>
      </div>
      ${tablas}
      <p class="nota nota-escala" data-nota-escala hidden>${tx.notaEscala}</p>
      <button type="button" class="boton claro" data-anadir-compra>${icono("bolsa")}<span>${tx.anadirCompra}</span></button>
      ${r.utensilios.length ? `<h2>${tx.utensilios}</h2><ul class="utensilios">${r.utensilios.map((x) => `<li>${enLinea(x)}</li>`).join("")}</ul>` : ""}
      ${alergenos.length ? `<h2>${tx.alergenos}</h2><p class="alergenos">${alergenos.map((a) => `<span class="chip a">${esc(nombreAlergeno(a, r.idioma))}</span>`).join(" ")}</p>` : ""}
    </section>
    <section class="col-pasos" aria-labelledby="t-pasos">
      <h2 id="t-pasos">${tx.pasos}</h2>
      <ol class="pasos" data-pasos>${pasos}</ol>
      ${seguridad.length ? `<div class="seguridad"><h3>${tx.seguridad}</h3><ul>${seguridad.map((s) => `<li>${esc(r.idioma === "en" ? s.en : s.es)}</li>`).join("")}</ul></div>` : ""}
      ${r.notas ? `<h2>${tx.notas}</h2><div class="notas">${bloque(r.notas)}</div>` : ""}
    </section>
  </div>

  <div class="navegar-pasos" data-navegar hidden>
    <button type="button" class="boton claro" data-anterior>${tx.anterior}</button>
    <span data-paso-actual aria-live="polite"></span>
    <button type="button" class="boton" data-siguiente>${tx.siguiente}</button>
  </div>

  <aside class="acciones">
    <section class="prueba${cocineros.length ? "" : " sin-probar"}" id="prueba" aria-labelledby="t-prueba">
      <h2 id="t-prueba">${cocineros.length ? tx.probadaPor(cocineros.length) : tx.sinProbarTitulo}</h2>
      ${
        cocineros.length
          ? `<p>${tx.pruebaCon} ${cocineros.map((x) => `<a href="https://github.com/${esc(x)}">@${esc(x)}</a>`).join(", ")}.</p>`
          : `<p>${tx.pruebaSin(r.meta.referencias.length)}</p>`
      }
      ${
        op.repo
          ? `<p><a class="boton" href="${esc(enlaceCocinado(op, r))}" data-cocinado>${icono("lapiz")}<span>${cocineros.length ? tx.botonTestOtro : tx.botonTest}</span></a></p>
      <p class="nota">${tx.comoTest}</p>`
          : ""
      }
    </section>
    ${
      r.meta.referencias.length
        ? `<section class="referencias" id="contrastada" aria-labelledby="t-contrastada"><h2 id="t-contrastada">${tx.contrastadaCon}</h2><p class="nota">${tx.contrastadaNota}</p><ol>${r.meta.referencias
            .map((x) => `<li><a href="${esc(x)}" rel="nofollow noopener">${esc(etiquetaReferencia(x))}</a></li>`)
            .join("")}</ol></section>`
        : ""
    }
    <div class="mas-info">
      <p>${tx.por} <a href="https://github.com/${esc(r.meta.autor)}">@${esc(r.meta.autor)}</a>${r.meta.inspiracion ? `, ${tx.inspirada} ${enLinea(r.meta.inspiracion)}` : ""}.${
        formCocinado(op, r.idioma)
          ? ` <a href="${esc(conParametros(formCocinado(op, r.idioma)!, { receta: r.meta.titulo, archivo: rutaEnRepo(r.ruta, repoActual.raiz), idioma: r.idioma, tipo: "error" }))}">${tx.avisarError}</a>.`
          : editar
            ? ` <a href="${editar}">${tx.editar}</a>.`
            : ""
      }</p>
      <p>${tx.apps(`${r.slug}.cook`, `${r.slug}.json`)}</p>
    </div>
  </aside>
</article>${dialogoCocinado(r.idioma, op, { receta: r })}`;
  const alternos =
    traduccion && u
      ? [r, traduccion].map((x) => `\n<link rel="alternate" hreflang="${x.idioma}" href="${esc(`${u}/${rutaReceta(x)}.html`)}">`).join("") +
        `\n<link rel="alternate" hreflang="x-default" href="${esc(`${u}/${rutaReceta(r.idioma === "es" ? r : traduccion)}.html`)}">`
      : "";
  return pagina(
    {
      titulo: `${r.meta.titulo} | ¿Qué cocino?`,
      descripcion: descripcionCorta(r),
      cuerpo,
      raiz,
      canonica: url,
      idioma: r.idioma,
      tipo: "article",
      otroIdioma: traduccion ? `${raiz}${rutaReceta(traduccion)}.html` : undefined,
      cabeza:
        `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` +
        (fecha ? `\n<meta property="article:modified_time" content="${esc(fecha)}">` : "") +
        alternos,
    },
    op,
  );
}

function descripcionCorta(r: Receta): string {
  const d = r.descripcion.replace(/[*`_]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim();
  if (!d) return r.idioma === "en" ? `${r.meta.titulo} with exact quantities.` : `${r.meta.titulo} con cantidades exactas.`;
  return d.length <= 160 ? d : d.slice(0, 157).replace(/\s+\S*$/, "") + "…";
}

// ---------------------------------------------------------------- Portada

function tarjeta(r: Receta, tx: Textos): string {
  const d = aDatos(r);
  const alergenos = alergenosReceta(r);
  const n = d.cocinada_por.length;
  const cat = claveCategoria(d.categoria);
  const reposoLargo = d.tiempo.reposo >= 60 ? `<span class="reposo">${tx.espera(minutos(d.tiempo.reposo))}</span>` : "";
  return `<li class="tarjeta" data-buscar="${esc(
    [d.titulo, d.descripcion, d.region, d.pais, cat, ...d.etiquetas, ...d.ingredientes.map((i) => i.nombre)].join(" ").toLowerCase(),
  )}" data-categoria="${esc(cat)}" data-pais="${esc(d.pais ?? "")}" data-tiempo="${d.tiempo.activo}" data-dieta="${dieta(r)}" data-alergenos="${alergenos.join(",")}" data-probada="${n}">
  <p class="cat">${esc(mayuscula(cat))}</p>
  <h3><a href="${r.idioma === "en" ? "" : "r/"}${r.slug}.html">${esc(tituloTarjeta(d.titulo))}</a></h3>
  <p class="donde">${esc(origenTexto(d.region, d.pais))}</p>
  <p class="meta"><span class="tiempo">${icono("reloj")} ${esc(minutos(d.tiempo.activo))}</span>${reposoLargo}</p>
  <p class="meta pie-tarjeta">${puntosDificultad(d.dificultad, tx)}${etiquetaVeg(r)}${n ? `<span class="probada">${icono("check")}${tx.probadaPor(n)}</span>` : ""}</p>
</li>`;
}

function opciones(valores: string[], todos: string, etiqueta?: (v: string) => string): string {
  return [`<option value="">${todos}</option>`, ...valores.map((v) => `<option value="${esc(v)}">${esc(etiqueta ? etiqueta(v) : v)}</option>`)].join("");
}

/** La diferencia en cuatro líneas: lo que dicen otras recetas y lo que dice esta. */
function comparacion(idioma: Idioma): string {
  const en = idioma === "en";
  const filas = en
    ? [
        ["salt to taste", "4 g salt"],
        ["a splash of oil", "10 ml olive oil"],
        ["fry until done", "fry 12 min over medium heat"],
        ["a hot oven", "oven at 200 °C"],
      ]
    : [
        ["sal al gusto", "4 g de sal"],
        ["un chorrito de aceite", "10 ml de aceite de oliva"],
        ["fríe hasta que esté hecho", "fríe 12 min a fuego medio"],
        ["horno fuerte", "horno a 200 °C"],
      ];
  return `<figure class="comparacion">
  <table>
    <thead><tr><th scope="col">${en ? "Other recipes say" : "Otras recetas dicen"}</th><th scope="col">${en ? "Here it says" : "Aquí pone"}</th></tr></thead>
    <tbody>${filas.map(([a, b]) => `<tr><td><span class="vago">${esc(a)}</span></td><td>${esc(b).replace(/(\d) (°C|g|ml|min)\b/g, "$1\u00a0$2")}</td></tr>`).join("")}</tbody>
  </table>
</figure>`;
}

function paginaIndice(todas: Receta[], idioma: Idioma, op: OpcionesWeb): string {
  const tx = TEXTOS[idioma];
  const en = idioma === "en";
  const recetas = todas.filter((r) => r.idioma === idioma);
  const raiz = en ? "../" : "";
  const orden = (a: string, b: string) => a.localeCompare(b, idioma);
  const lista = ordenCategorias(idioma);
  const posicion = (c: string) => (lista.includes(c) ? lista.indexOf(c) : lista.length);
  const cats = [...new Set(recetas.map((r) => claveCategoria(r.meta.categoria)).filter(Boolean))].sort((a, b) => posicion(a) - posicion(b) || orden(a, b));
  const paises = [...new Set(recetas.map((r) => r.meta.pais ?? "").filter(Boolean))].sort(orden);
  const probadas = recetas.filter((r) => r.meta.cocinadaPor.length).length;
  const sinProbar = recetas.length - probadas;
  const alergenosPresentes = ["gluten", "lacteos", "huevo", "frutos-cascara", "pescado", "crustaceos", "moluscos"];
  // Con JavaScript abre la ventana «La he cocinado» con un selector; sin él, va directo al formulario.
  const formulario = enlaceCocinado(op, undefined, idioma);
  const cuentalo = (texto: string) =>
    formulario ? `<a href="${esc(formulario)}" data-cocinado>${texto}</a>` : `<a href="${raiz}${RUTAS[idioma].aportar}#sin-probar">${texto}</a>`;
  // «entre 3 y 5»: lo que de verdad hay en las referencias, para no prometer de más.
  const nRefs = recetas.map((r) => r.meta.referencias.length);
  const [minR, maxR] = [Math.min(...nRefs), Math.max(...nRefs)];
  const contrastadas = !recetas.length || minR === 0 ? "" : minR === maxR ? String(minR) : en ? `${minR} to ${maxR}` : `entre ${minR} y ${maxR}`;
  const llamada = !sinProbar
    ? ""
    : probadas
      ? en
        ? `<p class="llamada">${sinProbar} ${sinProbar === 1 ? "recipe has" : "recipes have"} not been tried yet with these quantities. ${cuentalo("If you cook one, tell us")}.</p>`
        : `<p class="llamada">${sinProbar} ${sinProbar === 1 ? "receta está" : "recetas están"} sin probar todavía con estas cantidades. ${cuentalo("Si cocinas una, cuéntalo")}.</p>`
      : en
        ? `<p class="llamada">${contrastadas ? `Every recipe is checked against ${contrastadas} published ones, but nobody` : "Nobody"} has cooked them yet with these exact numbers. ${cuentalo("Cook one and tell us how it went")}.</p>`
        : `<p class="llamada">${contrastadas ? `Cada receta está contrastada con ${contrastadas} recetas publicadas, pero aún nadie las` : "Aún nadie ha cocinado estas recetas"} ha cocinado con estos números exactos. ${cuentalo("Cocina una y cuéntanos cómo salió")}.</p>`;
  const cuerpo = `
<section class="portada">
  <div class="portada-texto">
    <h1>${en ? `Recipes with <span class="marcador">exact</span> grams and minutes` : `Recetas con los gramos y los minutos <span class="marcador">exactos</span>`}</h1>
    <p class="lema">${
      en
        ? "No “<span class=\"vago\">a pinch</span>”, no “<span class=\"vago\">to taste</span>”. Every ingredient is weighed and every step has its time and temperature, so it works the first time and not the third."
        : "Aquí no hay «<span class=\"vago\">una pizca</span>» ni «<span class=\"vago\">al gusto</span>». Cada ingrediente va pesado y cada paso lleva su tiempo y su temperatura, para que salga a la primera y no a la tercera."
    }</p>
    ${llamada}
    <p class="botones"><button type="button" class="boton" data-azar>${icono("dado")}<span>${en ? "Pick one for me" : "Elige una por mí"}</span></button> <a class="boton claro" href="${raiz}${RUTAS[idioma].aportar}">${icono("lapiz")}<span>${tx.aportar}</span></a></p>
    ${op.repo ? `<p><a href="https://github.com/${op.repo}">${en ? "If you liked it, a star on GitHub really helps" : "Si te ha gustado, una estrella en GitHub ayuda mucho"}</a></p>` : ""}
  </div>
  ${comparacion(idioma)}
</section>${dialogoCocinado(idioma, op, { lista: recetas })}
<section class="buscador" aria-labelledby="t-lista">
  <h2 id="t-lista">${tx.recetas} <span class="resultado" data-resultado aria-live="polite">(${recetas.length})</span></h2>
  <div class="filtros">
    <input type="search" placeholder="${en ? "Search: tortilla, chickpeas, Galicia" : "Busca: tortilla, garbanzos, Galicia"}" data-buscar-input aria-label="${en ? "Search" : "Buscar"}">
    <select data-filtro="categoria" aria-label="${en ? "Type of dish" : "Tipo de plato"}">${opciones(cats, en ? "Type of dish" : "Tipo de plato", mayuscula)}</select>
    <select data-filtro="pais" aria-label="${en ? "Country" : "País"}">${opciones(paises, en ? "Country" : "País")}</select>
    <select data-filtro="tiempo" aria-label="${en ? "Time at the stove" : "Tiempo en la cocina"}"><option value="">${en ? "Time" : "Tiempo"}</option><option value="20">${en ? "Up to 20 min" : "Hasta 20 min"}</option><option value="45">${en ? "Up to 45 min" : "Hasta 45 min"}</option><option value="90">${en ? "Up to 1 h 30 min" : "Hasta 1 h 30 min"}</option></select>
    <select data-filtro="dieta" aria-label="${en ? "Diet" : "Dieta"}"><option value="">${en ? "Diet" : "Dieta"}</option><option value="vegetariana">${en ? "Vegetarian" : "Vegetariana"}</option><option value="vegana">${en ? "Vegan" : "Vegana"}</option></select>
    <select data-filtro="sin" aria-label="${en ? "Allergens" : "Alérgenos"}">${opciones(alergenosPresentes, en ? "Allergens" : "Alérgenos", (a) => (en ? "No " : "Sin ") + nombreAlergeno(a, idioma))}</select>
    ${probadas ? `<label><input type="checkbox" data-filtro="probadas"> ${en ? "Only tried ones" : "Solo las probadas"}</label>` : ""}
  </div>
  <ul class="rejilla" data-rejilla>
${recetas.map((r) => tarjeta(r, tx)).join("\n")}
  </ul>
  <p class="vacio" data-sin-resultados hidden>${en ? "No recipe matches those filters." : "Ninguna receta cumple esos filtros."} <button type="button" class="enlace" data-quitar-filtros>${en ? "Clear filters" : "Quitar filtros"}</button></p>
</section>`;
  const u = op.url?.replace(/\/$/, "");
  return pagina(
    {
      titulo: en ? "¿Qué cocino? Recipes with exact grams and minutes" : "¿Qué cocino? Recetas con los gramos y los minutos exactos",
      descripcion: en
        ? "Recipes from Spain and Latin America with every ingredient weighed and every step timed. Change the servings, make the shopping list and cook step by step."
        : "Recetas de España y Latinoamérica con cada ingrediente pesado y cada paso con su tiempo. Cambia las raciones, haz la lista de la compra y cocina paso a paso.",
      cuerpo,
      raiz,
      idioma,
      canonica: u ? (en ? `${u}/en/` : `${u}/`) : undefined,
      otroIdioma: en ? "../index.html" : "en/index.html",
      cabeza: u ? `<link rel="alternate" hreflang="es" href="${esc(u)}/">\n<link rel="alternate" hreflang="en" href="${esc(u)}/en/">\n<link rel="alternate" hreflang="x-default" href="${esc(u)}/">` : "",
    },
    op,
  );
}

// ---------------------------------------------------------------- Compra, aportar y 404

function paginaCompra(idioma: Idioma, op: OpcionesWeb): string {
  const en = idioma === "en";
  const tx = TEXTOS[idioma];
  const raiz = en ? "../" : "";
  const cuerpo = `
<h1>${tx.compra}</h1>
<p class="lema">${en ? "Everything the recipes you add need, already added up. It stays on this phone or computer; nothing is sent anywhere." : "Lo que necesitan las recetas que añadas, ya sumado. Se queda en este móvil u ordenador: no se envía a ningún sitio."}</p>
<div class="compra-recetas" data-compra-recetas></div>
<table class="ingredientes compra" data-compra-lista></table>
<div class="vacio caja-vacia" data-compra-vacia><p>${en ? "No recipes yet." : "Todavía no hay ninguna receta."}</p><p>${en ? "Open one, choose the servings and press “Add to shopping list”." : "Abre una, elige las raciones y pulsa «Añadir a la lista de la compra»."}</p><p><a class="boton claro" href="${raiz}${RUTAS[idioma].indice}">${en ? "See the recipes" : "Ver las recetas"}</a></p></div>
<p class="botones" data-compra-botones hidden><button type="button" class="boton" data-compra-copiar>${icono("copiar")}<span>${en ? "Copy list" : "Copiar lista"}</span></button> <button type="button" class="enlace" data-compra-vaciar>${en ? "Empty the list" : "Vaciar la lista"}</button></p>`;
  return pagina(
    {
      titulo: `${tx.compra} | ¿Qué cocino?`,
      descripcion: en ? "Shopping list with exact quantities, added up from the recipes you choose." : "Lista de la compra con cantidades exactas, sumada a partir de las recetas que elijas.",
      cuerpo,
      raiz,
      idioma,
      otroIdioma: en ? "../compra.html" : "en/shopping.html",
    },
    op,
  );
}

function enlaceNueva(op: OpcionesWeb, idioma: Idioma): string | undefined {
  if (!op.repo) return undefined;
  const v = encodeURIComponent(idioma === "en" ? PLANTILLA_EN : PLANTILLA_ES);
  return `https://github.com/${op.repo}/new/${op.rama}?filename=recetas/${idioma}/${idioma === "en" ? "your-recipe-name" : "nombre-de-tu-receta"}.md&value=${v}`;
}


function paginaAportar(recetas: Receta[], buscadas: string[], op: OpcionesWeb): string {
  const archivo = enlaceNueva(op, "es");
  const github = op.repo ? enlaceFormulario(op.repo, FORMULARIO_NUEVA) : "";
  const sinCuenta = formReceta(op, "es") ? conParametros(formReceta(op, "es")!, { idioma: "es" }) : "";
  const formulario = sinCuenta || github;
  const pedir = op.repo ? enlaceFormulario(op.repo, FORMULARIO_BUSCADA) : "";
  const cocinado = enlaceCocinado(op, undefined, "es");
  const delIdioma = recetas.filter((r) => r.idioma === "es");
  const sinProbar = delIdioma.filter((r) => !r.meta.cocinadaPor.length);
  const repo = op.repo ? `https://github.com/${op.repo}` : "";
  const cuerpo = `
<h1>Añade tu receta</h1>
${
  sinCuenta
    ? `<p class="lema">Solo hace falta haberla cocinado. No tienes que registrarte en ningún sitio ni saber programar.</p>
<h2>Cómo se hace</h2>
<ol class="pasos-aportar">
  <li><b>Cocínala</b> y apunta más o menos cuánto pones de cada cosa y cuántos minutos lleva cada paso. Si tienes báscula, mejor; si no, vale con «2 cucharadas» o «1 cebolla mediana».</li>
  <li><b>Pulsa «Escribir mi receta»</b> y rellena cuatro casillas: nombre del plato, raciones, ingredientes y pasos. Cada una trae un ejemplo.</li>
  <li><b>Envíalo.</b> Si quieres, deja un correo por si nos falta algo, por ejemplo cuántos ml son «un chorrito».</li>
  <li><b>La revisamos y la publicamos</b> con tu nombre, si nos lo has dejado.</li>
</ol>
<p><a class="boton grande" href="${esc(sinCuenta)}">${icono("lapiz")}<span>Escribir mi receta</span></a></p>
${github ? `<p class="nota">¿Sabes usar GitHub? También puedes mandarla por <a href="${esc(github)}">su formulario</a>${archivo ? ` o <a href="${archivo}">escribirla directamente en su formato</a>` : ""}.</p>` : ""}`
    : `<p class="lema">Hace falta haberla cocinado, una báscula y una cuenta gratuita en GitHub. No hace falta saber programar.</p>
<p>GitHub es la web donde se guarda el recetario. Allí rellenas un formulario con tu receta, nosotros la revisamos y, cuando está lista, aparece aquí.</p>
<h2>Cómo se hace</h2>
<ol class="pasos-aportar">
  <li><b>Cocínala</b> y apunta cuánto pones de cada cosa (mejor pesado; si no, como lo mediste) y los minutos de cada paso.</li>
  <li><b>Pulsa «Escribir mi receta».</b> Se abre un formulario en GitHub con un ejemplo en cada casilla: nombre del plato, raciones, tiempos, ingredientes y pasos.</li>
  <li><b>Rellénalo y envíalo</b> con el botón verde del final. GitHub tiene los botones en inglés: es el que pone «Create».</li>
  <li><b>La revisamos y la publicamos.</b> Si falta algo, por ejemplo cuántos ml son «un chorrito», te lo preguntamos en esa misma página y GitHub te avisa por correo.</li>
</ol>
${formulario ? `<p><a class="boton grande" href="${esc(formulario)}">${icono("lapiz")}<span>Escribir mi receta</span></a></p>` : ""}
${archivo ? `<p class="nota">¿Sabes usar GitHub? <a href="${archivo}">Escribe la receta directamente en su formato</a>: se abre el archivo con la plantilla ya escrita${repo ? ` (si sale vacío, copia <a href="${repo}/blob/${op.rama}/plantilla/receta.md">esta</a>)` : ""}.</p>` : ""}`
}
<h2>Las reglas</h2>
<ul>
  <li>Cantidades en gramos, kilos, mililitros, litros o unidades (2 huevos). Si no la pesaste, pon cómo lo mediste (2 cucharadas, 1 vaso) y nosotros lo pasamos a gramos antes de publicarla.</li>
  <li>Cada paso con sus minutos, y el horno con sus grados.</li>
  <li>Texto tuyo, escrito desde cero. Puedes mirar las cantidades de otras recetas, pero no copiar su texto ni sus fotos.</li>
  <li>Al enviarla, la receta pasa a ser de todos (dominio público).</li>
</ul>
${
  sinProbar.length
    ? `<h2 id="sin-probar">Recetas sin probar todavía</h2>
<p>Están escritas y comparadas con recetas publicadas, pero nadie las ha cocinado aún con estas cantidades exactas. Cocinar una y contar si sale bien (o qué cambiarías) es la forma más fácil de ayudar.</p>
${cocinado ? `<p><a class="boton" href="${esc(cocinado)}" data-cocinado>${icono("lapiz")}<span>He cocinado una</span></a></p>` : ""}`
    : ""
}
${buscadas.length ? `<h2>Recetas que faltan</h2>\n<p>Por ejemplo: ${buscadas.slice(0, 6).map((b) => esc(/\*\*(.+?)\*\*/.exec(b)?.[1] ?? b.replace(/\s*\(.*$/, ""))).join(", ")}… Si es la de tu tierra, mejor.${pedir ? ` ¿Echas en falta otra? <a href="${esc(pedir)}">Pídela</a>.` : ""}</p>` : ""}
${repo ? `<p class="nota">¿Programas? El código de la web, el revisor de recetas y los datos están en <a href="${repo}">GitHub</a>.</p>` : ""}
${dialogoCocinado("es", op, { lista: delIdioma })}`;
  return pagina(
    { titulo: "Añade tu receta | ¿Qué cocino?", descripcion: "Cómo añadir una receta con cantidades exactas sin saber programar, o contar que has probado una que ya está.", cuerpo, raiz: "", idioma: "es", otroIdioma: "en/contribute.html" },
    op,
  );
}

function paginaContribute(recetas: Receta[], op: OpcionesWeb): string {
  const archivo = enlaceNueva(op, "en");
  const github = op.repo ? enlaceFormulario(op.repo, FORMULARIO_NUEVA, { title: "New recipe: " }) : "";
  const sinCuenta = formReceta(op, "en") ? conParametros(formReceta(op, "en")!, { idioma: "en" }) : "";
  const formulario = sinCuenta || github;
  const cocinado = enlaceCocinado(op, undefined, "en");
  const delIdioma = recetas.filter((r) => r.idioma === "en");
  const sinProbar = delIdioma.filter((r) => !r.meta.cocinadaPor.length);
  const repo = op.repo ? `https://github.com/${op.repo}` : "";
  const cuerpo = `
<h1>Add your recipe</h1>
${
  sinCuenta
    ? `<p class="lema">You only need to have cooked it. No sign-up anywhere, no coding.</p>
<h2>How it works</h2>
<ol class="pasos-aportar">
  <li><b>Cook it</b> and note roughly how much of each thing you use and how many minutes each step takes. A kitchen scale is best; if you have none, “2 tablespoons” or “1 medium onion” is fine.</li>
  <li><b>Press “Write my recipe”</b> and fill in four boxes: dish, servings, ingredients and steps. Each one has an example.</li>
  <li><b>Send it.</b> If you like, leave an email in case something is missing, say how many ml “a splash” is.</li>
  <li><b>We check it and publish it</b> with your name, if you left one.</li>
</ol>
<p><a class="boton grande" href="${esc(sinCuenta)}">${icono("lapiz")}<span>Write my recipe</span></a></p>
${github ? `<p class="nota">Do you know GitHub? You can also send it through <a href="${esc(github)}">its form</a>${archivo ? ` or <a href="${archivo}">write it directly in its format</a>` : ""}.</p>` : ""}`
    : `<p class="lema">You need to have cooked it, a kitchen scale and a free GitHub account. You do not need to know how to code.</p>
<p>GitHub is the site where the cookbook is kept. You fill in a form there with your recipe, we check it and, once it is ready, it shows up here.</p>
<h2>How it works</h2>
<ol class="pasos-aportar">
  <li><b>Cook it</b> and note how much of each thing you use (weighed is best; otherwise as you measured it) and the minutes of each step.</li>
  <li><b>Press “Write my recipe”.</b> A form opens on GitHub with an example in every box: dish, servings, times, ingredients and steps.</li>
  <li><b>Fill it in and send it</b> with the green “Create” button at the end.</li>
  <li><b>We check it and publish it.</b> If something is missing, say how many ml “a splash” is, we ask you on that same page and GitHub lets you know by email.</li>
</ol>
${formulario ? `<p><a class="boton grande" href="${esc(formulario)}">${icono("lapiz")}<span>Write my recipe</span></a></p>` : ""}
${archivo ? `<p class="nota">Do you know GitHub? <a href="${archivo}">Write the recipe directly in its format</a>: the file opens with the template already written${repo ? ` (if it opens empty, copy <a href="${repo}/blob/${op.rama}/plantilla/receta.md">this one</a>; the keys are in Spanish, the English ones also work)` : ""}.</p>` : ""}`
}
<h2>The rules</h2>
<ul>
  <li>Quantities in grams, kilos, millilitres, litres or units (2 eggs). If you did not weigh it, write how you measured it (2 tablespoons, 1 cup) and we convert it to grams before publishing.</li>
  <li>Every step with its minutes, and the oven with its degrees (°C).</li>
  <li>Your own text, written from scratch. You may look up other recipes' quantities, not copy their text or photos.</li>
  <li>Once sent, the recipe belongs to everyone (public domain).</li>
</ul>
${
  sinProbar.length
    ? `<h2 id="sin-probar">Recipes not tried yet</h2>
<p>They are written and compared with published recipes, but nobody has cooked them yet with these exact quantities. Cooking one and telling us whether it works (or what you would change) is the easiest way to help.</p>
${cocinado ? `<p><a class="boton" href="${esc(cocinado)}" data-cocinado>${icono("lapiz")}<span>I cooked one</span></a></p>` : ""}`
    : ""
}
${repo ? `<p class="nota">Do you code? The site, the recipe checker and the data are on <a href="${repo}">GitHub</a>.</p>` : ""}
${dialogoCocinado("en", op, { lista: delIdioma })}`;
  return pagina(
    { titulo: "Add your recipe | ¿Qué cocino?", descripcion: "How to add a recipe with exact quantities without knowing how to code, or tell us you tried one.", cuerpo, raiz: "../", idioma: "en", otroIdioma: "../aportar.html" },
    op,
  );
}

function pagina404(op: OpcionesWeb): string {
  // GitHub Pages sirve 404.html en cualquier ruta: los enlaces tienen que ser absolutos.
  const raiz = op.url ? op.url.replace(/\/$/, "") + "/" : "/";
  const cuerpo = `
<section class="portada portada-404">
  <div class="portada-texto">
    <h1>Esta página no existe</h1>
    <p class="lema">Puede que se haya movido o que el enlace esté mal escrito. Las recetas siguen todas en la portada.</p>
    <p class="botones"><a class="boton" href="${raiz}index.html">Ver las recetas</a> <a class="boton claro" href="${raiz}en/index.html" lang="en" hreflang="en">Recipes in English</a></p>
  </div>
</section>`;
  return pagina({ titulo: "Página no encontrada | ¿Qué cocino?", descripcion: "Página no encontrada.", cuerpo, raiz, idioma: "es", otroIdioma: `${raiz}en/index.html` }, op);
}

function leerFuentes(recetas: Receta[]): Record<string, string> {
  const ruta = recetas[0]?.ruta ? join(dirname(dirname(recetas[0].ruta)), "fuentes.json") : "";
  try {
    return JSON.parse(readFileSync(ruta, "utf8")) as Record<string, string>;
  } catch {
    return {};
  }
}

/** `recetas/formularios.json`: las direcciones de los formularios sin cuenta, `{ "receta": "…", "cocinado": "…" }`. */
export function leerFormularios(recetas: Receta[]): Partial<OpcionesWeb> {
  const ruta = recetas[0]?.ruta ? join(dirname(dirname(recetas[0].ruta)), "formularios.json") : "";
  try {
    const f = JSON.parse(readFileSync(ruta, "utf8")) as { receta?: string; cocinado?: string; receta_en?: string; cocinado_en?: string };
    const valida = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);
    return { formReceta: valida(f.receta), formCocinado: valida(f.cocinado), formRecetaEn: valida(f.receta_en), formCocinadoEn: valida(f.cocinado_en) };
  } catch {
    return {};
  }
}

function leerBuscadas(recetas: Receta[]): string[] {
  const ruta = recetas[0]?.ruta ? join(dirname(dirname(recetas[0].ruta)), "buscadas.md") : "";
  try {
    return readFileSync(ruta, "utf8")
      .split("\n")
      .map((l) => /^\s*[-*]\s+(.+)$/.exec(l)?.[1])
      .filter((x): x is string => !!x);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- Construcción

/** Genera la web completa. Devuelve el número de recetas. */
export function construirWeb(recetas: Receta[], op: OpcionesWeb): number {
  const ordenadas = [...recetas].sort((a, b) => a.meta.titulo.localeCompare(b.meta.titulo, "es"));
  const s = op.salida;
  repoActual = leerRepo(ordenadas);
  titulosFuentes = leerFuentes(recetas);
  for (const d of ["r", "en", "js"]) mkdirSync(join(s, d), { recursive: true });

  // Una versión por contenido: el CSS y el JS se piden con ?v= y el service worker renueva su caché.
  const leerActivo = (f: string) => readFileSync(join(ACTIVOS, f), "utf8");
  const h = createHash("sha256");
  for (const f of ["estilos.css", "app.js", "sw.js"]) h.update(leerActivo(f));
  for (const f of ["escala.js", "compra.js"]) h.update(readFileSync(join(AQUI, f), "utf8"));
  versionActivos = h.digest("hex").slice(0, 10);

  for (const f of ["estilos.css", "app.js"]) copyFileSync(join(ACTIVOS, f), join(s, f));
  writeFileSync(join(s, "sw.js"), leerActivo("sw.js").replace(/__VERSION__/g, versionActivos));
  // La lógica de escalar y sumar es la misma que la de la CLI: se copia tal cual.
  for (const f of ["escala.js", "compra.js"]) copyFileSync(join(AQUI, f), join(s, "js", f));
  for (const f of ["favicon.svg", "og.png", "icono-180.png", "icono-192.png", "icono-512.png", "icono-maskable-512.png"])
    if (existsSync(join(ACTIVOS, f))) copyFileSync(join(ACTIVOS, f), join(s, f));
  writeFileSync(join(s, ".nojekyll"), "");

  const datos = ordenadas.map((r) => ({ ...aDatos(r), alergenos: alergenosReceta(r), url: `${rutaReceta(r)}.html` }));
  writeFileSync(join(s, "recetas.json"), JSON.stringify({ generado: new Date().toISOString().slice(0, 10), licencia: "CC0-1.0", recetas: datos }));
  // La lista de la compra solo necesita los ingredientes: un archivo pequeño que se lleva bien sin conexión.
  writeFileSync(
    join(s, "compra.json"),
    JSON.stringify({ recetas: datos.map((d) => ({ slug: d.slug, idioma: d.idioma, titulo: d.titulo, raciones: d.raciones, ingredientes: d.ingredientes, url: d.url })) }),
  );

  for (const r of ordenadas) {
    const base = join(s, rutaReceta(r));
    const traduccion = ordenadas.find((x) => x.slug === r.slug && x.idioma !== r.idioma);
    writeFileSync(`${base}.html`, paginaReceta(r, op, traduccion));
    writeFileSync(`${base}.cook`, aCooklang(r));
    writeFileSync(`${base}.json`, JSON.stringify(aDatos(r), null, 2));
    for (const [f, an, al] of FORMATOS) writeFileSync(`${base}-${f}.svg`, tarjetaSvg(r, an, al));
  }
  writeFileSync(join(s, "index.html"), paginaIndice(ordenadas, "es", op));
  writeFileSync(join(s, "en", "index.html"), paginaIndice(ordenadas, "en", op));
  writeFileSync(join(s, "compra.html"), paginaCompra("es", op));
  writeFileSync(join(s, "en", "shopping.html"), paginaCompra("en", op));
  writeFileSync(join(s, "aportar.html"), paginaAportar(ordenadas, leerBuscadas(recetas), op));
  writeFileSync(join(s, "en", "contribute.html"), paginaContribute(ordenadas, op));
  writeFileSync(join(s, "404.html"), pagina404(op));

  const iconos = [
    { src: "icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    { src: "favicon.svg", sizes: "any", type: "image/svg+xml" },
  ].filter((i) => existsSync(join(s, i.src)));
  writeFileSync(
    join(s, "manifest.webmanifest"),
    JSON.stringify({
      name: "¿Qué cocino?",
      short_name: "Qué cocino",
      description: "Recetas con los gramos y los minutos exactos",
      start_url: "./index.html",
      scope: "./",
      display: "standalone",
      background_color: "#fffaf2",
      theme_color: "#fffaf2",
      lang: "es",
      icons: iconos,
    }),
  );

  if (op.url) {
    const u = op.url.replace(/\/$/, "");
    const dia = (f?: string) => (f ? f.slice(0, 10) : undefined);
    const ultima = (rs: Receta[]) => rs.map((r) => fechaReceta(r, repoActual) ?? "").sort().pop() || undefined;
    const urls: [string, string | undefined][] = [
      [`${u}/`, ultima(ordenadas.filter((r) => r.idioma === "es"))],
      [`${u}/en/`, ultima(ordenadas.filter((r) => r.idioma === "en"))],
      [`${u}/aportar.html`, undefined],
      [`${u}/en/contribute.html`, undefined],
      ...ordenadas.map((r): [string, string | undefined] => [`${u}/${rutaReceta(r)}.html`, fechaReceta(r, repoActual)]),
    ];
    writeFileSync(
      join(s, "sitemap.xml"),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map(([x, f]) => `  <url><loc>${esc(x)}</loc>${dia(f) ? `<lastmod>${dia(f)}</lastmod>` : ""}</url>`)
        .join("\n")}\n</urlset>\n`,
    );
    writeFileSync(join(s, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${u}/sitemap.xml\n`);
  }
  return ordenadas.length;
}
