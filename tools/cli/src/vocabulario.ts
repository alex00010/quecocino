/**
 * Vocabulario del linter: expresiones vagas, medidas caseras, unidades imperiales y verbos de cocción.
 * Cada entrada lleva el arreglo que se sugiere a quien escribe la receta.
 */
import type { Idioma } from "./tipos.js";

/** Texto en los dos idiomas. */
export interface Bilingue {
  es: string;
  en: string;
}

export interface Vaga {
  /** Expresión regular sin anclas. Se busca sin distinguir mayúsculas y como palabra completa. */
  patron: string;
  /** Cómo se cita en el mensaje. */
  texto: string;
  /** Las expresiones en español solo se escriben en español; las inglesas se buscan en las dos. */
  idioma: Idioma;
  /** Arreglo en el idioma de la expresión. */
  arreglo: string;
  /** Para las expresiones inglesas: el arreglo cuando aparecen en una receta en español. */
  arregloEs?: string;
  /**
   * Dónde se busca. Por defecto, en toda la receta. «tabla»: solo en los nombres de los ingredientes
   * («unos cuencos» en un paso no es una cantidad). «pasos»: en la tabla y los pasos (en las notas,
   * «some people…» es prosa). «sin-descripcion»: todo menos la descripción.
   */
  ambito?: "tabla" | "pasos" | "sin-descripcion";
}

/** Números escritos con letras, que no hacen vago a «unos»: «unos tres minutos». */
const NUMEROS_EN_LETRAS = "uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|cincuenta|cien";

export const VAGAS: Vaga[] = [
  // Español (España y América)
  { idioma: "es", patron: "al\\s+gusto", texto: "al gusto", arreglo: "pesa lo que echas tú: «sal: 4 g»" },
  { idioma: "es", patron: "a\\s+gusto(?!\\s+de)", texto: "a gusto", arreglo: "pon la cantidad que usas" },
  { idioma: "es", patron: "seg[uú]n\\s+(?:tu\\s+|el\\s+)?gusto", texto: "según gusto", arreglo: "pon la cantidad que usas" },
  { idioma: "es", patron: "a\\s+ojo", texto: "a ojo", arreglo: "pésalo una vez y apunta el número" },
  { idioma: "es", patron: "c\\.?\\s?s\\.?(?=\\s|$|[,;)])", texto: "c/s", arreglo: "pon la cantidad en g o ml" },
  { idioma: "es", patron: "c/s", texto: "c/s", arreglo: "pon la cantidad en g o ml" },
  { idioma: "es", patron: "c\\.\\s?n\\.", texto: "c.n.", arreglo: "pon la cantidad en g o ml" },
  { idioma: "es", patron: "cantidad\\s+(?:suficiente|necesaria)", texto: "cantidad suficiente", arreglo: "pon la cantidad en g o ml" },
  { idioma: "es", patron: "lo\\s+que\\s+(?:admita|pida|necesite|haga\\s+falta)", texto: "lo que admita", arreglo: "pon la cantidad que usaste" },
  { idioma: "es", patron: "una\\s+pizca|pizca\\s+de", texto: "una pizca", arreglo: "una pizca de sal ≈ 0,5 g; pon el número" },
  { idioma: "es", patron: "un\\s+pellizco", texto: "un pellizco", arreglo: "≈ 0,5-1 g; pon el número" },
  { idioma: "es", patron: "un\\s+buen\\s+chorr(?:o|ito)|un\\s+buen\\s+trozo", texto: "un buen chorro", arreglo: "pon los ml o los g" },
  {
    idioma: "es",
    patron: "(?:corr[ií]ge(?:l[oa]s?)?|rectifica(?:r|l[oa])?)(?:\\s+de)?(?:\\s+(?:sal|punto|sabor|aci?dez))?(?![^.;]*\\d)",
    texto: "corregir/rectificar",
    arreglo: "di cuánto: «si está soso, 1 g más de sal»",
  },
  { idioma: "es", patron: "en\\s+peque[ñn]as\\s+cantidades|poco\\s+a\\s+poco\\s+hasta\\s+que", texto: "en pequeñas cantidades", arreglo: "di el paso y el tope: «de 100 en 100 ml, hasta 400 ml»" },
  { idioma: "es", patron: "un\\s+chorr(?:ito|o|et[oó]n)", texto: "un chorrito", arreglo: "mídelo: un chorrito de aceite ≈ 10 ml" },
  { idioma: "es", patron: "un\\s+hilo\\s+de(?!\\s+\\d)", texto: "un hilo de", arreglo: "mídelo: ≈ 5-10 ml" },
  { idioma: "es", patron: "un\\s+(?:buen\\s+)?pu[ñn]ad(?:o|ito)", texto: "un puñado", arreglo: "pésalo en g" },
  {
    idioma: "es",
    ambito: "sin-descripcion",
    // «un poco de sal», «añade un poco más.»; no «un poco subida» (grado, no cantidad).
    patron: "un\\s+(?:poc(?:o|uito|ito)|poquito)(?:\\s+m[aá]s)?(?=\\s+de(?![\\p{L}])|\\s*[.,;:)]|\\s*$)",
    texto: "un poco",
    arreglo: "pon la cantidad exacta",
  },
  { idioma: "es", patron: "(?:una|un)\\s+(?:nuez|nuecita)\\s+de", texto: "una nuez de", arreglo: "pésalo: una nuez de mantequilla ≈ 10 g" },
  { idioma: "es", patron: "(?:un\\s+(?:buen\\s+)?trozo|un\\s+pedazo|un\\s+cacho)(?!\\s+de\\s+\\d)", texto: "un trozo", arreglo: "pésalo en g" },
  {
    idioma: "es",
    patron: "vasos?\\s+de(?!\\s+(?:la\\s+|el\\s+)?(?:batidora|t[uú]rmix|licuadora|robot|vidrio|cristal))",
    texto: "un vaso",
    arreglo: "un vaso no es una medida (de 150 a 250 ml): mídelo en ml o pésalo",
  },
  { idioma: "es", patron: "una\\s+taza|taza\\s+de", texto: "una taza", arreglo: "las tazas van de 240 a 250 ml: mídelo en ml o pésalo" },
  { idioma: "es", patron: "(?:un\\s+cazo|un\\s+cuenco|un\\s+bol)\\s+de(?!\\s+\\d)", texto: "un cazo de", arreglo: "mídelo en ml o pésalo" },
  { idioma: "es", patron: "(?:cucharada|cucharadita|cuchara|cdta?s?\\.?)\\s+(?:colmada|rasa|generosa|grande|pequeña)", texto: "cucharada colmada", arreglo: "pésalo en g o mídelo en ml" },
  { idioma: "es", patron: "abundante\\s+(?:agua|aceite|sal)|agua\\s+abundante|aceite\\s+abundante", texto: "abundante", arreglo: "pon el volumen: «agua: 2 l»" },
  { idioma: "es", patron: "hasta\\s+cubrir|hasta\\s+que\\s+(?:lo|la|los|las)\\s+cubra", texto: "hasta cubrir", arreglo: "pon los ml que usaste" },
  { idioma: "es", patron: "lo\\s+necesario|lo\\s+justo|lo\\s+que\\s+sea", texto: "lo necesario", arreglo: "pon la cantidad exacta" },
  {
    idioma: "es",
    patron: "(?:salpimient[ae]|salpimentar|sazona|sazonar|condimenta|condimentar)(?:l[oa]s?)?\\b(?![^.;]*\\d+(?:[.,]\\d+)?\\s*g\\b)",
    texto: "salpimentar sin cantidad",
    arreglo: "di los gramos: «sazona con 3 g de sal y 0,5 g de pimienta»",
  },
  { idioma: "es", patron: "cucharad(?:a|as|ita|itas)\\s+de(?!\\s+(?:madera|servir|palo))", texto: "cucharada de", arreglo: "1 cucharada = 15 ml, 1 cucharadita = 5 ml: escribe los ml o los g" },
  { idioma: "es", patron: "vasit(?:o|os)\\s+de|copit(?:a|as)\\s+de|chupito\\s+de", texto: "un vasito de", arreglo: "mídelo en ml" },
  { idioma: "es", patron: "unos\\s+cuantos|unas\\s+cuantas|a\\s+discreci[oó]n|al\\s+tanteo|al\\s+paladar|a\\s+su\\s+gusto", texto: "unos cuantos", arreglo: "pon la cantidad exacta" },
  {
    idioma: "es",
    ambito: "pasos",
    patron: "(?:un[oa]s|vari[oa]s)\\s+(?:hojas|ramas|ramitas|gotas|granos|hebras|rodajas|lonchas|trozos|dados|tacos|tiras|cucharadas|cucharaditas|chorritos|cubitos|hielos|dientes)",
    texto: "unos/unas…",
    arreglo: "cuéntalo o pésalo: «2 hojas», «0,1 g de azafrán»",
  },
  {
    idioma: "es",
    ambito: "tabla",
    patron: `un[oa]s\\s+(?!(?:\\d|(?:${NUMEROS_EN_LETRAS}|minutos|segundos|horas|d[ií]as|veces|cuant[oa]s|poc[oa]s)(?![\\p{L}])))\\p{L}+|unos\\s+poc[oa]s|unas\\s+poc[oa]s`,
    texto: "unos/unas…",
    arreglo: "cuéntalo o pésalo: «2 hojas», «0,1 g de azafrán»",
  },
  { idioma: "es", ambito: "tabla", patron: "vari[oa]s\\s+(?!(?:tandas|veces|partes|trozos|d[ií]as|horas|minutos)(?![\\p{L}]))\\p{L}+", texto: "varios", arreglo: "cuéntalos: «3 ramitas»" },
  { idioma: "es", patron: "un\\s+rato|un\\s+ratito|unos\\s+minutos|unos\\s+segundos|unas\\s+horas|un\\s+par\\s+de\\s+minutos", texto: "un rato", arreglo: "pon los minutos: «8 min»" },
  { idioma: "es", patron: "(?:fuego|temperatura)\\s+(?:adecuad[oa]|correct[oa]|necesari[oa])", texto: "fuego adecuado", arreglo: "di bajo, medio o alto, o los °C" },
  { idioma: "es", patron: "horno\\s+(?:caliente|fuerte|suave|moderado)", texto: "horno fuerte", arreglo: "pon los °C: «horno a 180 °C»" },

  // Inglés (se buscan también en recetas en español)
  { idioma: "en", patron: "to\\s+taste", texto: "to taste", arreglo: "weigh what you use: «salt: 4 g»", arregloEs: "pesa lo que echas tú: «sal: 4 g»" },
  { idioma: "en", patron: "as\\s+(?:needed|required)", texto: "as needed", arreglo: "write the exact amount", arregloEs: "pon la cantidad exacta" },
  { idioma: "en", patron: "a\\s+pinch|pinch\\s+of", texto: "a pinch", arreglo: "a pinch of salt ≈ 0.5 g; write the number", arregloEs: "una pizca ≈ 0,5 g; pon el número" },
  { idioma: "en", patron: "a\\s+dash|dash\\s+of", texto: "a dash", arreglo: "measure it: ≈ 1 ml", arregloEs: "mídelo: ≈ 1 ml" },
  { idioma: "en", patron: "a\\s+splash|splash\\s+of", texto: "a splash", arreglo: "measure it in ml", arregloEs: "mídelo en ml" },
  { idioma: "en", patron: "a\\s+(?:small\\s+|large\\s+|big\\s+|generous\\s+|good\\s+)?handful", texto: "a handful", arreglo: "weigh it in g", arregloEs: "pésalo en g" },
  { idioma: "en", patron: "a\\s+knob(?:\\s+of)?", texto: "a knob of", arreglo: "weigh it (≈ 10 g of butter)", arregloEs: "pésalo: ≈ 10 g de mantequilla" },
  { idioma: "en", patron: "a\\s+drizzle|drizzle\\s+of", texto: "a drizzle", arreglo: "measure it in ml", arregloEs: "mídelo en ml" },
  { idioma: "en", patron: "a\\s+glug", texto: "a glug", arreglo: "measure it in ml", arregloEs: "mídelo en ml" },
  {
    idioma: "en",
    ambito: "sin-descripcion",
    // «a little oil», «a little more»; no «a little saltier» (grado, no cantidad).
    patron: "a\\s+(?:little|bit)(?:\\s+(?:bit|more|of))?(?!\\s+\\p{L}+er(?![\\p{L}]))",
    texto: "a little",
    arreglo: "write the exact amount",
    arregloEs: "pon la cantidad exacta",
  },
  {
    idioma: "en",
    ambito: "pasos",
    patron: "a\\s+few(?!\\s+(?:minutes|seconds|hours|times|more\\s+(?:minutes|seconds))(?![\\p{L}]))",
    texto: "a few",
    arreglo: "count or weigh them: «3 slices», «20 g»",
    arregloEs: "cuéntalos o pésalos",
  },
  {
    idioma: "en",
    ambito: "pasos",
    // En un paso, «some» solo es una cantidad cuando se añade algo: «serve in some bowls» no lo es.
    patron: "(?:add|stir\\s+in|sprinkle(?:\\s+with)?|pour(?:\\s+in)?|top\\s+with|toss\\s+with|mix\\s+in|fold\\s+in|use|with)\\s+(?:some|several)(?=\\s+\\p{L})(?!\\s+(?:of|bowls?|plates?|glasses|cups|people)(?![\\p{L}]))",
    texto: "some",
    arreglo: "write the exact amount",
    arregloEs: "pon la cantidad exacta",
  },
  {
    idioma: "en",
    ambito: "tabla",
    patron: "(?:some|several)(?=\\s+\\p{L})(?!\\s+(?:of|people|cooks|recipes|versions|kind|sort|brands|regions|places|cases|time|may|might|will|can|could|should|is|are|was|were|gets?|stays?|remains?|left)(?![\\p{L}]))",
    texto: "some",
    arreglo: "write the exact amount",
    arregloEs: "pon la cantidad exacta",
  },
  {
    idioma: "en",
    // «Season with salt» es vago; «tomatoes in season» o «the season» no.
    patron: "(?<!\\b(?:in|the|this|that|of|a|per|peak|out\\s+of)\\s+)season(?:ing)?(?![^.;]*\\d+(?:\\.\\d+)?\\s*g\\b)(?![^.;]*to\\s+taste)",
    texto: "season",
    arreglo: "say the grams: «season with 3 g salt»",
    arregloEs: "di los gramos: «sazona con 3 g de sal»",
  },
  {
    idioma: "en",
    patron: "(?:table|tea)spoons?(?:\\s+of)?|tbsps?|tsps?",
    texto: "tablespoon",
    arreglo: "1 tbsp = 15 ml, 1 tsp = 5 ml: write ml or g",
    arregloEs: "1 tbsp = 15 ml, 1 tsp = 5 ml: escribe los ml o los g",
  },
  {
    idioma: "en",
    patron: "a\\s+(?:couple|few)\\s+(?:of\\s+)?minutes|a\\s+while|until\\s+done\\s*$",
    texto: "a few minutes",
    arreglo: "write the minutes: «8 min»",
    arregloEs: "pon los minutos: «8 min»",
  },
];

/** Equivalencia de una medida casera o imperial con g o ml. */
export interface Medida {
  /** A qué unidad se convierte. Sin `factor`, no hay equivalencia exacta: solo una pista. */
  a?: "g" | "ml";
  factor?: number;
  /** La equivalencia depende del ingrediente o del recipiente: se sugiere, no se aplica sola. */
  aproximada?: boolean;
  pista: Bilingue;
}

const CUCHARADA: Medida = {
  a: "ml",
  factor: 15,
  pista: { es: "si es sólido, pésalo (azúcar ≈ 12 g, harina ≈ 8 g, sal ≈ 18 g por cucharada)", en: "weigh solids (per tbsp: sugar ≈ 12 g, flour ≈ 8 g, salt ≈ 18 g)" },
};
const CUCHARADITA: Medida = {
  a: "ml",
  factor: 5,
  pista: { es: "si es sólido, pésalo (sal ≈ 6 g, azúcar ≈ 4 g, levadura química ≈ 4 g por cucharadita)", en: "weigh solids (per tsp: salt ≈ 6 g, sugar ≈ 4 g, baking powder ≈ 4 g)" },
};
const TAZA: Medida = {
  a: "ml",
  factor: 240,
  aproximada: true,
  pista: { es: "las tazas van de 240 a 250 ml, y una de harina pesa unos 125 g", en: "cups run 240-250 ml, and a cup of flour weighs about 125 g" },
};
const VASO: Medida = { pista: { es: "según el vaso, de 150 a 250 ml: mídelo o pésalo", en: "anywhere from 150 to 250 ml: measure or weigh it" } };
const PIZCA: Medida = { a: "g", factor: 0.5, aproximada: true, pista: { es: "una báscula de cocina marca 1 g: pon «1 | g»", en: "a kitchen scale reads 1 g: write «1 | g»" } };
const CHORRITO: Medida = { a: "ml", factor: 10, aproximada: true, pista: { es: "mídelo con una cuchara sopera (15 ml)", en: "measure it with a tablespoon (15 ml)" } };
const PUNADO: Medida = { pista: { es: "pesa el puñado", en: "weigh the handful" } };
const LATA: Medida = { pista: { es: "pon el peso neto de la lata en g", en: "write the can's net weight in g" } };
const SOBRE: Medida = { pista: { es: "pon el peso del sobre (uno de levadura química suele ser 16 g)", en: "write the sachet's weight in g" } };
const ONZA: Medida = { a: "g", factor: 28.35, pista: { es: "si es líquido, son onzas líquidas (30 ml)", en: "for liquids it's fl oz (30 ml)" } };
const LIBRA: Medida = { a: "g", factor: 453.6, pista: { es: "1 lb = 454 g", en: "1 lb = 454 g" } };
const ONZA_LIQUIDA: Medida = { a: "ml", factor: 29.57, pista: { es: "1 fl oz ≈ 30 ml", en: "1 fl oz ≈ 30 ml" } };
const CL: Medida = { a: "ml", factor: 10, pista: { es: "1 cl = 10 ml", en: "1 cl = 10 ml" } };
const DL: Medida = { a: "ml", factor: 100, pista: { es: "1 dl = 100 ml", en: "1 dl = 100 ml" } };
const MG: Medida = { a: "g", factor: 0.001, pista: { es: "500 mg = 0,5 g", en: "500 mg = 0.5 g" } };

/** Medidas que no se cuentan con un número suelto sino con «ud» y el nombre: «2 | ud | dientes de ajo». */
export const PIEZAS: Record<string, { es: string; en: string }> = {
  diente: { es: "dientes", en: "cloves" },
  dientes: { es: "dientes", en: "cloves" },
  hoja: { es: "hojas", en: "leaves" },
  hojas: { es: "hojas", en: "leaves" },
  rama: { es: "ramas", en: "sprigs" },
  ramas: { es: "ramas", en: "sprigs" },
  ramita: { es: "ramitas", en: "sprigs" },
  ramitas: { es: "ramitas", en: "sprigs" },
  rodaja: { es: "rodajas", en: "slices" },
  rodajas: { es: "rodajas", en: "slices" },
  loncha: { es: "lonchas", en: "slices" },
  lonchas: { es: "lonchas", en: "slices" },
  clove: { es: "dientes", en: "cloves" },
  cloves: { es: "dientes", en: "cloves" },
  leaf: { es: "hojas", en: "leaves" },
  leaves: { es: "hojas", en: "leaves" },
  sprig: { es: "ramitas", en: "sprigs" },
  sprigs: { es: "ramitas", en: "sprigs" },
  slice: { es: "rodajas", en: "slices" },
  slices: { es: "rodajas", en: "slices" },
};

/** Lo que alguien escribe en la columna «Unidad» y no es una unidad admitida. */
export const MEDIDAS_CASERAS: Record<string, Medida> = {
  cucharada: CUCHARADA, cucharadas: CUCHARADA, cda: CUCHARADA, cdas: CUCHARADA, tbsp: CUCHARADA, tbsps: CUCHARADA,
  tablespoon: CUCHARADA, tablespoons: CUCHARADA,
  cucharadita: CUCHARADITA, cucharaditas: CUCHARADITA, cdta: CUCHARADITA, cdtas: CUCHARADITA, tsp: CUCHARADITA, tsps: CUCHARADITA,
  teaspoon: CUCHARADITA, teaspoons: CUCHARADITA,
  taza: TAZA, tazas: TAZA, cup: TAZA, cups: TAZA,
  vaso: VASO, vasos: VASO, glass: VASO,
  pizca: PIZCA, pizcas: PIZCA, pinch: PIZCA, pinches: PIZCA,
  chorrito: CHORRITO, chorro: CHORRITO, splash: CHORRITO,
  puñado: PUNADO, puñados: PUNADO, handful: PUNADO,
  lata: LATA, latas: LATA, can: LATA, cans: LATA, tin: LATA,
  sobre: SOBRE, sobres: SOBRE, sachet: SOBRE, packet: SOBRE,
  oz: ONZA, onza: ONZA, onzas: ONZA, ounce: ONZA, ounces: ONZA,
  lb: LIBRA, lbs: LIBRA, libra: LIBRA, libras: LIBRA, pound: LIBRA, pounds: LIBRA,
  "fl oz": ONZA_LIQUIDA, "fl. oz": ONZA_LIQUIDA,
  cl: CL, dl: DL, mg: MG,
};

/**
 * Formas verbales que implican calor o espera: el paso tiene que decir cuánto tiempo.
 * Sin tildes, porque el texto se compara sin tildes («dóralas» → «doralas»).
 * Admiten pronombre pegado (-lo, -la, -los, -las, -se).
 */
export const VERBOS_CON_TIEMPO_ES = [
  "frie", "freir", "sofrie", "sofreir", "hierve", "hervir", "cuece", "cocer", "hornea", "hornear",
  "asa", "asar", "dora", "dorar", "rehoga", "rehogar", "pocha", "pochar", "confita", "confitar", "guisa", "guisar",
  "estofa", "estofar", "reduce", "reducir", "tuesta", "tostar", "carameliza", "caramelizar", "gratina", "gratinar",
  "saltea", "saltear", "escalda", "escaldar", "blanquea", "blanquear", "macera", "macerar", "marina", "marinar",
  "reposa", "reposar", "enfria", "enfriar", "refrigera", "refrigerar", "cuaja", "cuajar", "fermenta", "fermentar",
  "leva", "levar", "amasa", "amasar", "calienta", "calentar", "precalienta", "precalentar", "derrite", "derretir",
  "funde", "fundir", "infusiona", "infusionar", "remoja", "remojar", "cocina", "cocinar",
  // subjuntivos frecuentes: «deja que hierva», «hasta que se dore»
  "hierva", "cueza", "dore", "doren", "poche", "sofria", "reduzca", "cuaje", "repose", "enfrie",
  "fermente", "leve", "tueste", "confite", "caramelice", "gratine",
];

/**
 * Formas que también son sustantivo o adjetivo. Con pronombre pegado («ásalos», «marínalo») siempre son verbo.
 * - sustantivo («el asa», «la cocina», «a guisa de»): no cuenta detrás de un artículo o una preposición.
 * - adjetivo («sal marina», «alubia pocha»): solo cuenta al empezar la frase o detrás de un nexo («lava y marina»).
 */
export const AMBIGUOS_ES: Record<string, "sustantivo" | "adjetivo"> = {
  asa: "sustantivo", cocina: "sustantivo", guisa: "sustantivo", marina: "adjetivo", pocha: "adjetivo",
};
export const DETERMINANTES_ES = new Set([
  "el", "la", "los", "las", "un", "una", "del", "al", "su", "sus", "tu", "tus", "mi", "este", "esta", "ese", "esa", "por", "de", "en", "con", "a",
]);
export const NEXOS_ES = new Set([
  "y", "e", "o", "u", "ni", "luego", "despues", "entonces", "ahora", "primero", "finalmente", "ultimo", "tambien", "ya", "se", "que", "tanto",
]);

export const VERBOS_CON_TIEMPO_EN = [
  "fry", "saute", "sauté", "boil", "simmer", "bake", "roast", "brown", "toast", "caramelize", "caramelise", "braise",
  "stew", "reduce", "grill", "broil", "blanch", "poach", "steam", "marinate", "rest", "chill", "refrigerate", "proof",
  "prove", "rise", "knead", "heat", "preheat", "melt", "steep", "soak", "cook",
];
/** Detrás de estas palabras, «boil», «roast» o «grill» son sustantivos: «bring to a boil», «on the grill». */
export const DETERMINANTES_EN = new Set([
  "a", "an", "the", "this", "that", "these", "those", "its", "your", "their", "his", "her", "our", "each", "every", "any", "no", "of", "on", "at",
  "from", "into", "under", "over", "for",
]);

/** Con estos verbos basta con la temperatura («precalienta el horno a 180 °C»). */
export const VERBOS_VALE_TEMPERATURA = /^(calienta|calentar|precalienta|precalentar|heat|preheat)/;

/** Expresiones con un verbo de cocción que no son una cocción: cambios de fuego, adjetivos, sustantivos. */
export const NO_ES_COCCION =
  /\b(polvos?|papel|bandeja|molde|fuente|rejilla|guantes?|levadura)\s+(de|del|para)\s+(el\s+)?(hornear|horno|freir|asar)\b|\bbaking\s+(powder|soda|sheet|tray|paper|dish|tin|pan)\b|\b(reduce|reducir|baja|bajar|lower)\s+(el\s+|the\s+)?(fuego|calor|temperatura|heat)\b|\bbrown\s+(sugar|rice|bread|butter)\b|\bgolden[- ]brown\b|\bthe\s+rest\b|\b(from|off|on|over|to)\s+(the\s+)?(low|medium|high|medium-high|medium-low)?\s*heat\b|\b(low|medium|high)\s+heat\b|\bheat-?proof\b|\bcook(book|ware|er)\b|\ba\s+guisa\s+de\b/g;

/** Señales de que el paso usa el horno. */
export const HORNO = /\b(horno|hornea|hornear|gratina|gratinar|oven|bake|roast|broil)\b/i;
/** Señales de fritura en aceite (se recomienda poner °C). */
export const FRITURA = /\b(fr[ií]e|fre[ií]r|fr[ií]elas|fr[ií]elos|deep[- ]fry|fry)\b/i;

/**
 * Categorías: una sola dimensión, los capítulos de un recetario de toda la vida (de qué es el plato).
 * El momento o el papel en la comida («plato principal», «guarnición», «tapa») va en las etiquetas.
 * El orden es el de los menús de la web.
 */
export const CATEGORIAS_ES = [
  "entrantes y tapas", "ensaladas", "sopas y cremas", "arroces y pastas", "legumbres", "verduras", "huevos",
  "pescados y mariscos", "carnes", "panes y masas", "salsas", "postres y dulces", "desayunos", "bebidas", "conservas",
];
export const CATEGORIAS_EN = [
  "starters and tapas", "salads", "soups", "rice and pasta", "legumes", "vegetables", "eggs",
  "fish and seafood", "meat", "bread and dough", "sauces", "desserts and sweets", "breakfast", "drinks", "preserves",
];

/** Lo que la gente escribe por costumbre y la categoría que le corresponde. */
export const CATEGORIA_PARECIDA: Record<string, string> = {
  aperitivo: "entrantes y tapas", aperitivos: "entrantes y tapas", entrante: "entrantes y tapas", entrantes: "entrantes y tapas",
  entrada: "entrantes y tapas", entradas: "entrantes y tapas", tapa: "entrantes y tapas", tapas: "entrantes y tapas",
  ensalada: "ensaladas", sopa: "sopas y cremas", sopas: "sopas y cremas", crema: "sopas y cremas", cremas: "sopas y cremas",
  arroz: "arroces y pastas", arroces: "arroces y pastas", pasta: "arroces y pastas", pastas: "arroces y pastas",
  legumbre: "legumbres", verdura: "verduras", hortalizas: "verduras", huevo: "huevos",
  pescado: "pescados y mariscos", pescados: "pescados y mariscos", marisco: "pescados y mariscos", mariscos: "pescados y mariscos",
  carne: "carnes", pan: "panes y masas", panes: "panes y masas", masa: "panes y masas", masas: "panes y masas", "pan y masas": "panes y masas",
  salsa: "salsas", postre: "postres y dulces", postres: "postres y dulces", dulce: "postres y dulces", dulces: "postres y dulces",
  desayuno: "desayunos", bebida: "bebidas", conserva: "conservas",
  appetizer: "starters and tapas", appetizers: "starters and tapas", starter: "starters and tapas", starters: "starters and tapas",
  salad: "salads", soup: "soups", rice: "rice and pasta", legume: "legumes", beans: "legumes",
  vegetable: "vegetables", egg: "eggs", fish: "fish and seafood", seafood: "fish and seafood", bread: "bread and dough",
  sauce: "sauces", dessert: "desserts and sweets", desserts: "desserts and sweets", sweet: "desserts and sweets", sweets: "desserts and sweets",
  drink: "drinks", preserve: "preserves",
};

/** Papeles en la comida, no categorías: se proponen como etiqueta. */
export const NO_ES_CATEGORIA = /^(plato principal|primer plato|segundo plato|plato [uú]nico|guarnici[oó]n|acompañamiento|merienda|cena|comida|main( course| dish)?|side( dish)?|lunch|dinner|snack)$/i;
