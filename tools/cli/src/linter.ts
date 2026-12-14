import { sinAcentos } from "./alergenos.js";
import { nombreBase } from "./compra.js";
import { choqueConDieta, dietasDe, esOpcional } from "./dietas.js";
import { aBase, formatoNumero } from "./escala.js";
import { CLAVES_CONOCIDAS, PUNTO_DE_MILES, UNIDADES, temperaturasEn, tiemposMencionados } from "./leer.js";
import { aCelsius, equivalencia, imperialesEn } from "./medidas.js";
import type { Idioma, Ingrediente, Problema, Receta } from "./tipos.js";
import {
  AMBIGUOS_ES,
  CATEGORIA_PARECIDA,
  CATEGORIAS_EN,
  CATEGORIAS_ES,
  NO_ES_CATEGORIA,
  DETERMINANTES_EN,
  DETERMINANTES_ES,
  FRITURA,
  HORNO,
  MEDIDAS_CASERAS,
  NEXOS_ES,
  NO_ES_COCCION,
  PIEZAS,
  VAGAS,
  VERBOS_CON_TIEMPO_EN,
  VERBOS_CON_TIEMPO_ES,
  VERBOS_VALE_TEMPERATURA,
} from "./vocabulario.js";

export interface OpcionesLint {
  /** Exige al menos una persona en `cocinada_por` (para los PR con recetas nuevas). */
  estricto?: boolean;
  /** Admite cucharada (15 ml) y cucharadita (5 ml) con aviso. Para recetarios ajenos. */
  permisivo?: boolean;
}

/** Ingredientes que nunca se cuentan por unidades. */
const NUNCA_UD =
  /^(sal|azucar|harina|aceite|agua|leche|caldo|mantequilla|vinagre|vino|nata|arroz|pimenton|comino|oregano|pimienta molida|levadura|cacao|miel|salt|sugar|flour|oil|water|milk|stock|butter|vinegar|wine|cream|rice|paprika|honey)\b/;
/** Sal de verdad («sal», «sal gorda», «sea salt»), no «salsa» ni «mantequilla sin sal». */
const ES_SAL = /(^|\s)(sal|salt)(\s|$)/;
/** Más de esto por ración es sospechoso. */
const MAXIMO_POR_RACION = { g: 1500, ml: 1500, agua: 4000, sal: 25 };

const verbos = (l: string[]) => new RegExp(`(?<![a-z])(${l.join("|")})(l[oa]s?|se)?(?![a-z])`, "g");
const RE_VERBOS_ES = verbos(VERBOS_CON_TIEMPO_ES);
const RE_VERBOS_EN = verbos(VERBOS_CON_TIEMPO_EN);
const RE_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RE_USUARIO = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/;
/**
 * «Mientras el agua hierve, pica…», «Cuando hierva, añade…»: el verbo de la subordinada no es el paso
 * («Mientras, cuece…» sí lo es).
 */
const SUBORDINADA = /\b(mientras|cuando|en cuanto|una vez que|nada mas|while|when|once|as soon as)\s+(?!tanto\b)[^,.;]*/gi;
/** Pasos que solo mencionan el horno para sacar algo o apagarlo. */
const SACAR_DEL_HORNO = /\b(saca|sacar|retira|retirar|apaga|apagar|abre|abrir|take|remove|turn off)\b[^.;]*\b(horno|oven)\b/i;
/** Esperas fuera de la cocina: no cuentan para el tiempo declarado. */
const ESPERA_FUERA = /congel|remoj|nevera|frigor|refrigera|toda la noche|freez|soak|fridge|overnight/i;
/** Textos de la plantilla que delatan que no se ha rellenado. */
const DE_PLANTILLA =
  /tu-usuario-de-github|your-github-username|^nombre de la receta$|^recipe name$|ingrediente pesado|ingrediente medido|something weighed|something measured|^tu región$|^your region$|^Una o dos frases|^One or two sentences/i;
const SLUGS_DE_PLANTILLA = ["nombre-de-tu-receta", "nombre-de-la-receta", "recipe-name", "your-recipe-name"];

/** Quita lo que va entre comillas: citar «al gusto» no es usarlo. */
function sinCitas(t: string): string {
  return t.replace(/«[^»]*»|"[^"]*"|“[^”]*”|`[^`]*`/g, " ");
}

function slugDe(titulo: string): string {
  return sinAcentos(titulo)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const PATRONES_VAGOS = VAGAS.map((v) => ({
  ...v,
  // Palabra completa a los dos lados: «a pinch» no salta con «empieza a pinchar».
  re: new RegExp(`(^|[^\\p{L}])(${v.patron})(?![\\p{L}])`, "iu"),
}));

/**
 * Expresiones vagas de un texto. En la tabla no se quitan las citas: «sal "al gusto"» sigue siendo vago.
 * `seccion` dice dónde está el texto, para saltar lo que en prosa no es una cantidad.
 */
function buscarVagas(
  texto: string,
  idioma: Idioma,
  { citasValen = true, seccion = "pasos" }: { citasValen?: boolean; seccion?: "tabla" | "pasos" | "notas" | "descripcion" } = {},
): { texto: string; arreglo: string }[] {
  const t = citasValen ? sinCitas(texto) : texto;
  const out: { texto: string; arreglo: string }[] = [];
  for (const v of PATRONES_VAGOS) {
    if (v.idioma === "es" && idioma === "en") continue;
    if (v.ambito === "tabla" && seccion !== "tabla") continue;
    if (v.ambito === "pasos" && seccion !== "pasos" && seccion !== "tabla") continue;
    if (v.ambito === "sin-descripcion" && seccion === "descripcion") continue;
    if (v.re.test(t)) out.push({ texto: v.texto, arreglo: idioma === "es" ? (v.arregloEs ?? v.arreglo) : v.arreglo });
  }
  return out;
}

/** Verbos de cocción de un paso (ya sin tildes), descartando los usos como sustantivo o adjetivo. */
function verbosDeCoccion(plano: string, idioma: Idioma): string[] {
  const out: string[] = [];
  for (const m of plano.matchAll(idioma === "en" ? RE_VERBOS_EN : RE_VERBOS_ES)) {
    const forma = m[1];
    const previa = /([a-z]+)\s*$/.exec(plano.slice(0, m.index))?.[1];
    if (idioma === "en") {
      if (previa && DETERMINANTES_EN.has(previa)) continue;
    } else if (!m[2]) {
      const tipo = AMBIGUOS_ES[forma];
      if (tipo === "sustantivo" && previa && DETERMINANTES_ES.has(previa)) continue;
      if (tipo === "adjetivo" && previa && !NEXOS_ES.has(previa)) continue;
    }
    out.push(forma);
  }
  return out;
}

/** Fahrenheit escrito con cifra: «350 °F», «350 degrees F». */
const RE_FAHRENHEIT = /(?<![\d.,])(\d{2,3})\s*(?:°|º)\s*F\b|(?<![\d.,])(\d{2,3})\s*(?:degrees?\s+)?(?:fahrenheit|F\b)/i;

/** Comprueba una receta. Devuelve los problemas (errores y avisos), ordenados por línea. */
export function lint(r: Receta, op: OpcionesLint = {}): Problema[] {
  const ps: Problema[] = [...r.problemas];
  const idioma = r.idioma;
  const en = idioma === "en";
  const t = (es: string, ing: string) => (en ? ing.replace(/«/g, "“").replace(/»/g, "”") : es);
  const add = (p: Problema) => ps.push(p);
  const m = r.meta;
  const num = (n: number) => formatoNumero(n, idioma);

  // Nombre de archivo
  if (!RE_SLUG.test(r.slug)) {
    const slug = slugDe(m.titulo || r.slug);
    add({
      regla: "nombre-archivo",
      gravedad: "error",
      linea: 1,
      mensaje: t(`El archivo se llama en minúsculas, sin tildes ni espacios: «${slug}.md».`, `File names are lowercase ASCII with hyphens: «${slug}.md».`),
    });
  }

  // Front matter
  if (Object.keys(r.crudo).length) {
    const obligatorios: [boolean, string, string][] = [
      [!!m.titulo, "titulo", "title"],
      [Number.isInteger(m.raciones) && m.raciones >= 1 && m.raciones <= 100, "raciones (número entero)", "servings (whole number)"],
      [Number.isInteger(m.dificultad) && m.dificultad >= 1 && m.dificultad <= 5, "dificultad (de 1 a 5)", "difficulty (1 to 5)"],
      [!!m.categoria, "categoria", "category"],
      [!!m.autor, "autor (tu usuario de GitHub)", "author (your GitHub username)"],
    ];
    for (const [ok, es, ing] of obligatorios) {
      if (!ok) add({ regla: "campo-obligatorio", gravedad: "error", linea: 2, mensaje: t(`Falta o no vale: ${es}.`, `Missing or invalid: ${ing}.`) });
    }
    const tiempo = m.tiempo;
    if (!(tiempo.preparacion > 0 || tiempo.coccion > 0)) {
      add({
        regla: "campo-obligatorio",
        gravedad: "error",
        linea: 2,
        mensaje: t("Falta el tiempo en minutos: «tiempo: { preparacion: 15, coccion: 30 }».", "Missing time in minutes: «time: { prep: 15, cook: 30 }»."),
      });
    }
    for (const [k, v] of Object.entries(tiempo)) {
      if (v < 0 || !Number.isFinite(v)) {
        add({ regla: "campo-obligatorio", gravedad: "error", linea: 2, mensaje: t(`«tiempo.${k}» va en minutos, con un número.`, `«time.${k}» must be a number of minutes.`) });
      }
    }
    const cats = en ? CATEGORIAS_EN : CATEGORIAS_ES;
    const cat = m.categoria.trim().toLowerCase().replace(/\s+/g, " ");
    const lista = cats.join(", ");
    if (m.categoria && !cats.includes(cat)) {
      const sinTilde = cats.find((c) => sinAcentos(c) === sinAcentos(cat));
      const parecida = CATEGORIA_PARECIDA[sinAcentos(cat)] ?? CATEGORIA_PARECIDA[cat];
      const mensaje = sinTilde
        ? t(`La categoría se escribe «${sinTilde}».`, `Write the category as «${sinTilde}».`)
        : parecida && cats.includes(parecida)
          ? t(`Categoría «${m.categoria}»: aquí se llama «${parecida}».`, `Category «${m.categoria}»: here it is called «${parecida}».`)
          : NO_ES_CATEGORIA.test(cat)
            ? t(
                `«${m.categoria}» dice cuándo se come, no qué es: ponlo en «etiquetas» y elige la categoría por lo que lleva. Valen: ${lista}.`,
                `«${m.categoria}» says when it is eaten, not what it is: put it in «tags» and pick the category by what is in it. Valid: ${lista}.`,
              )
            : t(`Categoría «${m.categoria}» desconocida. Elige una: ${lista}.`, `Unknown category «${m.categoria}». Pick one: ${lista}.`);
      add({ regla: "categoria", gravedad: "error", linea: 2, mensaje });
    }
    if (m.autor && !RE_USUARIO.test(m.autor)) {
      add({ regla: "autor", gravedad: "error", linea: 2, mensaje: t(`«${m.autor}» no parece un usuario de GitHub.`, `«${m.autor}» doesn't look like a GitHub username.`) });
    }
    for (const u of m.referencias) {
      if (!/^https:\/\/[^\s]+\.[^\s]+$/.test(u)) {
        add({ regla: "referencias", gravedad: "error", linea: 2, mensaje: t(`«${u}» en referencias no es una URL https.`, `«${u}» in references isn't an https URL.`) });
      }
    }
    for (const u of m.cocinadaPor) {
      if (!RE_USUARIO.test(u)) {
        add({ regla: "cocinada-por", gravedad: "error", linea: 2, mensaje: t(`«${u}» en cocinada_por no parece un usuario de GitHub.`, `«${u}» in cooked_by doesn't look like a GitHub username.`) });
      }
    }
    const dePlantilla = [m.titulo, m.autor, m.region ?? "", ...m.cocinadaPor, r.descripcion.split("\n")[0], ...r.ingredientes.map((i) => i.nombre)].filter((x) =>
      DE_PLANTILLA.test(x.trim()),
    );
    if (SLUGS_DE_PLANTILLA.includes(r.slug)) dePlantilla.push(`${r.slug}.md`);
    if (dePlantilla.length) {
      const lista = [...new Set(dePlantilla)].map((x) => `«${x.slice(0, 40)}»`).join(", ");
      add({
        regla: "plantilla",
        gravedad: "error",
        linea: 2,
        mensaje: t(`Quedan textos de la plantilla: ${lista}. Pon los tuyos.`, `Template text left: ${lista}. Replace it with yours.`),
      });
    }
    for (const k of Object.keys(r.crudo)) {
      if (!CLAVES_CONOCIDAS.has(k.trim().toLowerCase())) {
        add({ regla: "campo-desconocido", gravedad: "aviso", linea: 2, mensaje: t(`Campo «${k}» desconocido. ¿Una errata?`, `Unknown field «${k}». Typo?`) });
      }
    }
    if (op.estricto && m.cocinadaPor.length === 0) {
      add({
        regla: "sin-probar",
        gravedad: "error",
        linea: 2,
        mensaje: t(
          "Nadie ha cocinado esta receta. Cocínala con estas cantidades y pon tu usuario en «cocinada_por».",
          "Nobody has cooked this recipe yet. Cook it with these amounts and add your username to «cooked_by».",
        ),
      });
    }
  }

  // Secciones
  if (!r.ingredientes.length && !ps.some((p) => p.regla === "tabla-ingredientes")) {
    add({
      regla: "seccion",
      gravedad: "error",
      linea: 1,
      mensaje: t("Falta «## Ingredientes» con la tabla «| Cantidad | Unidad | Ingrediente |».", "Missing «## Ingredients» with the «| Quantity | Unit | Ingredient |» table."),
    });
  }
  if (!r.pasos.length && !ps.some((p) => p.regla === "pasos-numerados")) {
    add({ regla: "seccion", gravedad: "error", linea: 1, mensaje: t("Falta «## Pasos» con los pasos numerados (1. 2. 3.).", "Missing «## Steps» with numbered steps.") });
  }
  if (!r.utensilios.length) {
    add({
      regla: "utensilios",
      gravedad: "aviso",
      linea: 1,
      mensaje: t("Falta «## Utensilios»: el tamaño de la sartén o del molde cambia los tiempos.", "Missing «## Equipment»: pan and tin sizes change the timings."),
    });
  }

  // Ingredientes
  const vistos = new Set<string>();
  for (const i of r.ingredientes) {
    for (const p of revisarIngrediente(i)) add(p);
    // Mismo ingrediente en dos filas solo es raro si se escribe igual («harina, para rebozar» es otra fila legítima).
    const clave = `${sinAcentos(i.nombre).replace(/\s+/g, " ").trim()}|${i.grupo ?? ""}`;
    if (vistos.has(clave)) {
      add({ regla: "duplicado", gravedad: "aviso", linea: i.linea, mensaje: t(`«${i.nombre}» sale dos veces en la tabla: súmalo en una fila.`, `«${i.nombre}» is listed twice: merge the rows.`) });
    }
    vistos.add(clave);
  }

  // Dieta
  for (const dieta of dietasDe(m.etiquetas)) {
    const etiqueta = en ? (dieta === "vegana" ? "vegan" : "vegetarian") : dieta;
    for (const i of r.ingredientes) {
      if (!choqueConDieta(i.nombre, dieta) || esOpcional(r, i.nombre, i.grupo)) continue;
      add({
        regla: "dieta",
        gravedad: "error",
        linea: i.linea,
        mensaje: t(
          `Etiqueta «${etiqueta}», pero «${nombreBase(i.nombre)}» no lo es: quita la etiqueta, cambia el ingrediente o márcalo «(opcional)».`,
          `Tagged «${etiqueta}», but «${nombreBase(i.nombre)}» isn't: drop the tag, swap the ingredient or mark it «(optional)».`,
        ),
      });
    }
  }

  // Pasos
  let minutosPasos = 0;
  let hornoConTemperatura = false;
  for (const p of r.pasos) {
    const texto = sinCitas(p.texto);
    for (const v of buscarVagas(p.texto, idioma)) {
      add({ regla: "sin-al-gusto", gravedad: "error", linea: p.linea, mensaje: `«${v.texto}» → ${v.arreglo}.` });
    }
    for (const x of imperialesEn(texto, idioma)) {
      add({ regla: "unidades-imperiales", gravedad: "error", linea: p.linea, mensaje: `«${x.texto}» → ${x.arreglo}.` });
    }
    const fahrenheit = (RE_FAHRENHEIT.test(texto) || /°\s?F\b|fahrenheit/i.test(texto)) && !p.temperaturas.length;
    const conTemperatura = p.temperaturas.length > 0 || fahrenheit;
    const plano = sinAcentos(texto).replace(SUBORDINADA, " ").replace(NO_ES_COCCION, " ");
    const verbo = verbosDeCoccion(plano, idioma);
    const conHorno = HORNO.test(plano);
    // «Calienta el horno» sin °C ya lo dice la regla del horno; no hace falta pedir también los minutos.
    const necesitaTiempo = verbo.some((v) => !((conTemperatura || conHorno) && VERBOS_VALE_TEMPERATURA.test(v)));
    if (verbo.length && necesitaTiempo && p.minutos === undefined) {
      add({
        regla: "tiempo",
        gravedad: "error",
        linea: p.linea,
        mensaje: t(
          `«${verbo[0]}» sin tiempo: añade los minutos («8 min»). La señal («hasta que dore») va de propina.`,
          `«${verbo[0]}» with no time: add the minutes («8 min»). The cue («until golden») is a bonus.`,
        ),
      });
    }
    if (conHorno && conTemperatura) hornoConTemperatura = true;
    if (conHorno && !conTemperatura && !hornoConTemperatura && !SACAR_DEL_HORNO.test(texto)) {
      add({ regla: "horno", gravedad: "error", linea: p.linea, mensaje: t("Horno sin temperatura: pon los °C («180 °C, arriba y abajo»).", "Oven with no temperature: add the °C («180 °C»).") });
    }
    if (FRITURA.test(texto) && !conTemperatura && !/fuego (bajo|medio|alto|suave|fuerte|medio-alto|medio-bajo)|low|medium|high heat/i.test(texto)) {
      add({ regla: "fritura", gravedad: "aviso", linea: p.linea, mensaje: t("Fritura sin temperatura: pon los °C del aceite o el fuego (bajo, medio, alto).", "Frying with no temperature: add the oil °C or the heat (low, medium, high).") });
    }
    for (const grados of p.temperaturas.filter((x) => x > 300)) {
      const c = aCelsius(grados);
      add({
        regla: "unidades-imperiales",
        gravedad: "error",
        linea: p.linea,
        mensaje: t(`${grados} °C no lo da un horno de casa. Si son °F, son ${c} °C.`, `No home oven does ${grados} °C. If that's °F, it's ${c} °C.`),
      });
    }
    if (!ESPERA_FUERA.test(texto)) minutosPasos += p.minutos ?? 0;
  }

  // Descripción y notas
  const prosa = [
    [r.descripcion, "descripcion", t("la descripción", "the description")],
    [r.notas, "notas", t("las notas", "the notes")],
  ] as const;
  for (const [texto, seccion, nombre] of prosa) {
    for (const l of texto.split("\n")) {
      for (const v of buscarVagas(l, idioma, { seccion })) {
        add({ regla: "sin-al-gusto", gravedad: "error", linea: 1, mensaje: `«${v.texto}» ${t("en", "in")} ${nombre} → ${v.arreglo}. («${l.trim().slice(0, 60)}»)` });
      }
    }
  }

  // Coherencia
  const pasosTexto = sinAcentos(r.pasos.map((p) => p.texto).join(" "));
  for (const i of r.ingredientes) {
    // También cuentan las palabras entre paréntesis: «jamón serrano (cured ham)» se usa si el paso dice «ham».
    const entreParentesis = [...i.nombre.matchAll(/\(([^)]*)\)/g)].map((x) => x[1]).join(" ");
    const palabras = sinAcentos(nombreBase(i.nombre) + " " + entreParentesis)
      .split(/[^a-z0-9ñ]+/)
      .filter((w) => w.length > 2 && !["de", "del", "con", "para", "the", "and", "sin", "una", "uno", "por"].includes(w));
    const raiz = (w: string) => w.replace(/(es|s)$/, "").slice(0, Math.max(4, w.length - 2));
    if (palabras.length && !palabras.some((w) => pasosTexto.includes(raiz(w)))) {
      add({
        regla: "ingrediente-sin-usar",
        gravedad: "aviso",
        linea: i.linea,
        mensaje: t(`«${i.nombre}» no sale en ningún paso: di cuándo entra.`, `«${i.nombre}» never shows up in the steps: say when it goes in.`),
      });
    }
  }
  const total = m.tiempo.preparacion + m.tiempo.coccion + m.tiempo.reposo;
  if (total > 0 && minutosPasos > total * 1.25 + 5) {
    add({
      regla: "tiempo-total",
      gravedad: "aviso",
      linea: 2,
      mensaje: t(
        `Los pasos suman ${Math.round(minutosPasos)} min y «tiempo» dice ${total}. Uno de los dos miente.`,
        `The steps add up to ${Math.round(minutosPasos)} min but «time» says ${total}. One of them is lying.`,
      ),
    });
  }

  // En inglés, comillas inglesas también en los mensajes que vienen del vocabulario.
  if (en) for (const p of ps) p.mensaje = p.mensaje.replace(/«/g, "“").replace(/»/g, "”");
  return ps.sort((a, b) => a.linea - b.linea);

  /** Cantidad, unidad, expresiones vagas y cantidades desmesuradas de una fila de la tabla. */
  function revisarIngrediente(i: Ingrediente): Problema[] {
    const out: Problema[] = [];
    const error = (regla: string, mensaje: string) => out.push({ regla, gravedad: "error", linea: i.linea, mensaje });
    const unidadTexto = String(i.unidad).trim().toLowerCase().replace(/\.$/, "");
    const cantidadSola = i.cantidadTexto.replace(/^=/, "").trim();
    const vagas = buscarVagas(i.nombre, idioma, { citasValen: false, seccion: "tabla" });
    // «| | | sal al gusto |»: un solo error, el de «al gusto», no tres.
    const soloVaga = vagas.length > 0 && !cantidadSola;

    if (!cantidadSola) {
      if (!soloVaga) error("cantidad", t(`«${i.nombre}» no tiene cantidad. Pésalo y pon el número.`, `«${i.nombre}» has no quantity. Weigh it and write the number.`));
    } else if (PUNTO_DE_MILES.test(cantidadSola)) {
      const sin = cantidadSola.replace(/\./g, "");
      error(
        "cantidad",
        t(`«${cantidadSola}» es ambiguo: «${sin}» sin punto o, si es decimal, «${num(Number(cantidadSola))}».`, `«${cantidadSola}» is ambiguous: write «${sin}» without separators.`),
      );
    } else if (i.cantidad === 0) {
      error("cantidad", t(`«${i.nombre}» con cantidad 0: si no lleva, quita la fila; si es muy poco, pésalo (0,5 g).`, `«${i.nombre}» has quantity 0: drop the row, or weigh it (0.5 g).`));
    } else if (Number.isNaN(i.cantidad)) {
      const conUnidad = /^(\d+(?:[.,]\d+)?)\s*([a-zA-Zñ]+\.?)$/.exec(cantidadSola);
      error(
        "cantidad",
        conUnidad
          ? t(
              `«${cantidadSola}»: el número va en «Cantidad» y la unidad en «Unidad» («${conUnidad[1]} | ${conUnidad[2]}»). «quecocino arregla» lo hace solo.`,
              `«${cantidadSola}»: the number goes in «Quantity» and the unit in «Unit» («${conUnidad[1]} | ${conUnidad[2]}»). «quecocino fix» does it for you.`,
            )
          : t(`«${cantidadSola}» no es una cantidad: solo el número (600, 1,5 o 1/2).`, `«${cantidadSola}» isn't a quantity: just the number (600, 1.5 or 1/2).`),
      );
    }

    if (!unidadTexto) {
      if (!soloVaga) error("unidad", t(`Falta la unidad de «${i.nombre}»: g, kg, ml, l o ud.`, `«${i.nombre}» has no unit: g, kg, ml, l or pcs.`));
    } else if (!UNIDADES[unidadTexto]) {
      const medida = MEDIDAS_CASERAS[unidadTexto];
      const pieza = PIEZAS[unidadTexto];
      const eq = equivalencia(i.cantidad, unidadTexto);
      const cuanto = `${cantidadSola} ${i.unidad}`;
      const conversion = eq ? `«${cuanto}» → ${eq.medida.aproximada ? "≈ " : ""}${num(eq.cantidad)} ${eq.unidad}${medida?.pista ? `; ${medida.pista[idioma]}` : ""}` : "";
      if (op.permisivo && /^(cucharadas?|cdas?|cucharaditas?|cdtas?|tbsps?|tsps?|tablespoons?|teaspoons?)$/.test(unidadTexto)) {
        out.push({ regla: "unidad", gravedad: "aviso", linea: i.linea, mensaje: t(`Vale en modo permisivo, pero ${conversion}.`, `Allowed in lenient mode, but ${conversion}.`) });
      } else if (pieza) {
        const nombre = en ? `${nombreBase(i.nombre)} ${pieza.en}` : `${pieza.es} de ${nombreBase(i.nombre)}`;
        error("unidad", t(`Las piezas se cuentan con «ud»: «${cantidadSola} | ud | ${nombre}».`, `Pieces are counted with «pcs»: «${cantidadSola} | pcs | ${nombre}».`));
      } else if (conversion) {
        error("unidad", `${conversion}.`);
      } else if (medida) {
        error("unidad", t(`«${i.unidad}» no es una unidad: ${medida.pista.es}.`, `«${i.unidad}» isn't a unit: ${medida.pista.en}.`));
      } else {
        error("unidad", t(`«${i.unidad}» no es una unidad válida: usa g, kg, ml, l o ud.`, `«${i.unidad}» isn't a valid unit: use g, kg, ml, l or pcs.`));
      }
    } else if (UNIDADES[unidadTexto] === "ud" && NUNCA_UD.test(sinAcentos(nombreBase(i.nombre)))) {
      error("unidad", t(`«${i.nombre}» no se cuenta por unidades: pésalo (g) o mídelo (ml).`, `«${i.nombre}» isn't counted in pieces: weigh it (g) or measure it (ml).`));
    }

    for (const v of vagas) error("sin-al-gusto", `«${v.texto}» → ${v.arreglo}.`);
    for (const x of imperialesEn(i.nombre, idioma)) error("unidades-imperiales", `«${x.texto}» → ${x.arreglo}.`);

    // Cantidades desmesuradas: un cero de más es el error más fácil de cometer y el más caro de cocinar.
    const unidad = UNIDADES[unidadTexto];
    if (!i.fijo && i.cantidad > 0 && unidad && unidad !== "ud" && r.meta.raciones >= 1) {
      const base = aBase(i.cantidad, unidad);
      const porRacion = base.cantidad / r.meta.raciones;
      const nombre = sinAcentos(nombreBase(i.nombre));
      const esSal = ES_SAL.test(nombre) && !/\bsin sal\b/.test(nombre);
      const limite = esSal ? MAXIMO_POR_RACION.sal : /^(agua|water)\b/.test(nombre) ? MAXIMO_POR_RACION.agua : MAXIMO_POR_RACION[base.unidad as "g" | "ml"];
      if (porRacion > limite) {
        const cifra = `${num(Math.round(porRacion))} ${base.unidad}`;
        out.push({
          regla: "cantidad-desmesurada",
          gravedad: "aviso",
          linea: i.linea,
          mensaje: esSal
            ? t(`${cifra} de sal por ración es mucha sal. ¿Sobra un cero?`, `${cifra} of salt per serving is a lot. An extra zero?`)
            : t(`${cifra} de «${i.nombre}» por ración. ¿Sobra un cero?`, `${cifra} of «${i.nombre}» per serving. An extra zero?`),
        });
      }
    }
    return out;
  }
}

/** Comprobaciones entre recetas: nombres de archivo repetidos entre idiomas no importan, títulos sí. */
export function lintColeccion(recetas: Receta[]): Map<string, Problema[]> {
  const out = new Map<string, Problema[]>();
  const añadir = (r: Receta, p: Problema) => out.set(r.ruta, [...(out.get(r.ruta) ?? []), p]);
  const agrupar = (clave: (r: Receta) => string | undefined) => {
    const grupos = new Map<string, Receta[]>();
    for (const r of recetas) {
      const k = clave(r);
      if (k) grupos.set(k, [...(grupos.get(k) ?? []), r]);
    }
    return [...grupos.entries()].filter(([, rs]) => rs.length > 1);
  };
  for (const [k, rs] of agrupar((r) => `${r.idioma}/${r.slug}`)) {
    for (const r of rs) {
      const en = r.idioma === "en";
      añadir(r, {
        regla: "duplicado",
        gravedad: "error",
        linea: 1,
        mensaje: en
          ? `${rs.length} recipes are called «${k}». Rename the file with the variant: «-no-onion».`
          : `Hay ${rs.length} recetas llamadas «${k}». Cambia el nombre del archivo con la variante: «-sin-cebolla».`,
      });
    }
  }
  for (const [, rs] of agrupar((r) => (r.meta.titulo ? `${r.idioma}/${sinAcentos(r.meta.titulo)}` : undefined))) {
    for (const r of rs) {
      const otras = rs.filter((x) => x !== r).map((x) => x.ruta).join(", ");
      añadir(r, {
        regla: "duplicado",
        gravedad: "aviso",
        linea: 2,
        mensaje:
          r.idioma === "en"
            ? `Same title as ${otras} («${r.meta.titulo}»). Add the variant to the title.`
            : `Mismo título que ${otras} («${r.meta.titulo}»). Añade la variante al título.`,
      });
    }
  }
  for (const r of recetas) {
    if (r.idioma !== "en") continue;
    const original = parejaEspañola(r, recetas);
    if (original) for (const p of compararTraduccion(original, r)) añadir(r, p);
  }
  return out;
}

/** La receta española de la que es traducción una inglesa: mismo archivo en la carpeta «es» (o, si no, el mismo nombre). */
function parejaEspañola(r: Receta, recetas: Receta[]): Receta | undefined {
  const candidatas = recetas.filter((x) => x.idioma === "es" && x.slug === r.slug);
  const espejo = r.ruta.replace(/(^|\/)en\//, "$1es/");
  return candidatas.find((x) => x.ruta === espejo) ?? (candidatas.length === 1 ? candidatas[0] : undefined);
}

/** «1,5 kg», «250 ml», «7 g» de un texto, pasados a g y ml y ordenados. */
function cantidadesMencionadas(texto: string): string[] {
  const out: string[] = [];
  for (const m of texto.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)(?![\p{L}\d])/giu)) {
    const unidad = UNIDADES[m[2].toLowerCase()];
    const base = aBase(Number(m[1].replace(",", ".")), unidad);
    out.push(`${Math.round(base.cantidad * 1000) / 1000} ${base.unidad}`);
  }
  return out.sort((a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b));
}

const mismaLista = (a: (string | number)[], b: (string | number)[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const lista = (xs: (string | number)[]) => (xs.length ? xs.join(", ") : "none");

/**
 * Una traducción al inglés tiene que dar los mismos números que su original en español: raciones, tiempos,
 * dificultad, cada fila de la tabla (ud = pcs, 1 kg = 1000 g), y los minutos, °C y gramos de cada paso,
 * de la entradilla y de las notas. Solo cambia el texto.
 */
function compararTraduccion(es: Receta, en: Receta): Problema[] {
  const out: Problema[] = [];
  const origen = es.ruta;
  const error = (linea: number, mensaje: string) => out.push({ regla: "traduccion", gravedad: "error", linea, mensaje: `${mensaje} (${origen})` });
  const a = es.meta;
  const b = en.meta;
  if (a.raciones !== b.raciones) error(2, `Servings: ${b.raciones}, but the Spanish recipe says ${a.raciones}.`);
  if (a.dificultad !== b.dificultad) error(2, `Difficulty: ${b.dificultad}, but the Spanish recipe says ${a.dificultad}.`);
  const nombres = { preparacion: "prep", coccion: "cook", reposo: "rest" } as const;
  for (const k of Object.keys(nombres) as (keyof typeof nombres)[]) {
    if (a.tiempo[k] !== b.tiempo[k]) error(2, `time.${nombres[k]}: ${b.tiempo[k]} min, but the Spanish recipe says ${a.tiempo[k]}.`);
  }

  if (es.ingredientes.length !== en.ingredientes.length) {
    error(en.ingredientes[0]?.linea ?? 1, `${en.ingredientes.length} ingredients, but the Spanish recipe has ${es.ingredientes.length}: keep the same rows, in the same order.`);
  } else {
    es.ingredientes.forEach((x, i) => {
      const y = en.ingredientes[i];
      const bx = aBase(x.cantidad, x.unidad);
      const by = aBase(y.cantidad, y.unidad);
      const mismo = bx.unidad === by.unidad && Math.abs(bx.cantidad - by.cantidad) < 1e-9 && x.fijo === y.fijo;
      if (!mismo) {
        const pcs = (u: string) => (u === "ud" ? "pcs" : u);
        error(y.linea, `“${y.cantidadTexto} ${pcs(y.unidad)} ${y.nombre}” doesn't match row ${i + 1} of the Spanish recipe: “${x.cantidadTexto} ${pcs(x.unidad)} ${x.nombre}”.`);
      }
    });
  }

  if (es.pasos.length !== en.pasos.length) {
    error(en.pasos[0]?.linea ?? 1, `${en.pasos.length} steps, but the Spanish recipe has ${es.pasos.length}: translate step by step.`);
  } else {
    es.pasos.forEach((x, i) => {
      const y = en.pasos[i];
      const tx = tiemposMencionados(x.texto);
      const ty = tiemposMencionados(y.texto);
      if (!mismaLista(tx, ty)) error(y.linea, `Step ${i + 1}: times ${lista(ty)} min, but the Spanish step says ${lista(tx)} min.`);
      const cx = [...x.temperaturas].sort((p, q) => p - q);
      const cy = [...y.temperaturas].sort((p, q) => p - q);
      if (!mismaLista(cx, cy)) error(y.linea, `Step ${i + 1}: temperatures ${lista(cy)} °C, but the Spanish step says ${lista(cx)} °C.`);
      const gx = cantidadesMencionadas(x.texto);
      const gy = cantidadesMencionadas(y.texto);
      if (!mismaLista(gx, gy)) error(y.linea, `Step ${i + 1}: amounts ${lista(gy)}, but the Spanish step says ${lista(gx)}.`);
    });
  }

  for (const [nombre, tx, ty] of [
    ["The intro gives", es.descripcion, en.descripcion],
    ["The notes give", es.notas, en.notas],
  ] as const) {
    const cosas: [string, string[], string[]][] = [
      ["times (min)", tiemposMencionados(tx), tiemposMencionados(ty)],
      ["temperatures (°C)", temperaturasEn(tx).sort((p, q) => p - q).map(String), temperaturasEn(ty).sort((p, q) => p - q).map(String)],
      ["amounts", cantidadesMencionadas(tx), cantidadesMencionadas(ty)],
    ];
    for (const [que, x, y] of cosas) {
      if (!mismaLista(x, y)) error(1, `${nombre} ${que} ${lista(y)}, but the Spanish recipe gives ${lista(x)}.`);
    }
  }
  return out;
}
