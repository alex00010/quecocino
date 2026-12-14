/** Lógica del servidor MCP, sin dependencias del protocolo (se prueba aparte). */
import { arreglar, escalar, formatoCantidad, leerReceta, lint, listaCompra, origenTexto, type DatosReceta, type Problema, type Receta } from "quecocino";

export type RecetaDatos = DatosReceta & { alergenos: string[] };

export function normalizar(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** Raíz simple para comparar singular/plural: «tomates» ≈ «tomate», «huevos» ≈ «huevo». */
function raiz(w: string): string {
  let n = normalizar(w);
  // «tomates»/«tomate» → «tomat»; «limones»/«limón» → «limon»; «huevos»/«huevo» → «huevo».
  if (n.length > 4 && n.endsWith("es")) n = n.slice(0, -2);
  else if (n.length > 3 && n.endsWith("s")) n = n.slice(0, -1);
  if (n.length > 4 && n.endsWith("e")) n = n.slice(0, -1);
  return n;
}

/** Nombres con los que un asistente puede pedir un alérgeno (es/en) → id del Anexo II. */
const SINONIMOS_ALERGENOS: Record<string, string[]> = {
  gluten: ["gluten", "trigo", "cereales con gluten", "celiaco", "celiacos", "wheat"],
  crustaceos: ["crustaceos", "crustaceo", "marisco crustaceo", "gambas", "langostinos", "crustaceans", "shellfish", "shrimp"],
  huevo: ["huevo", "huevos", "egg", "eggs"],
  pescado: ["pescado", "pescados", "fish"],
  cacahuete: ["cacahuete", "cacahuetes", "mani", "peanut", "peanuts"],
  soja: ["soja", "soya", "soy"],
  lacteos: ["lacteos", "lacteo", "leche", "lactosa", "dairy", "milk", "lactose"],
  "frutos-cascara": ["frutos-cascara", "frutos de cascara", "frutos secos", "nueces", "almendras", "avellanas", "tree nuts", "nuts"],
  apio: ["apio", "celery"],
  mostaza: ["mostaza", "mustard"],
  sesamo: ["sesamo", "ajonjoli", "sesame"],
  sulfitos: ["sulfitos", "sulfito", "dioxido de azufre", "sulphites", "sulfites"],
  altramuces: ["altramuces", "altramuz", "lupin", "lupine"],
  moluscos: ["moluscos", "molusco", "mejillones", "almejas", "calamar", "pulpo", "molluscs", "mollusks"],
};

/** «Frutos de cáscara» → «frutos-cascara». Lanza un error claro si no se reconoce. */
export function idAlergeno(texto: string): string {
  const t = normalizar(texto).replace(/[_]/g, " ");
  for (const [id, nombres] of Object.entries(SINONIMOS_ALERGENOS)) if (nombres.includes(t) || id === t) return id;
  throw new Error(
    `Alérgeno desconocido: «${texto}». Usa uno de: ${Object.keys(SINONIMOS_ALERGENOS).join(", ")} (también valen sus nombres en español o inglés).`,
  );
}

const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "con", "sin", "en", "y", "o", "para", "al", "a", "un", "una"]);

function palabras(t: string): string[] {
  return normalizar(t)
    .replace(/\(.*?\)/g, " ")
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 1 && !VACIAS.has(w))
    .map(raiz);
}

/** ¿El ingrediente de la receta coincide con lo que dice el usuario («tomate» ↔ «tomates maduros pera»)? */
export function coincide(ingrediente: string, buscado: string): boolean {
  const a = palabras(ingrediente.split(",")[0]);
  const b = palabras(buscado);
  return b.length > 0 && b.every((w) => a.includes(w));
}

/** Lo que se da por hecho que hay en cualquier cocina. */
const BASICOS = ["sal", "agua", "aceite", "pimienta negra", "azucar"];
export function esBasico(nombre: string): boolean {
  return BASICOS.some((b) => coincide(nombre, b));
}

/** Busca por slug; si hay versión en varios idiomas, prefiere el pedido (español por defecto). */
export function porSlug(recetas: RecetaDatos[], slug: string, idioma = "es"): RecetaDatos | undefined {
  return recetas.find((x) => x.slug === slug && x.idioma === idioma) ?? recetas.find((x) => x.slug === slug);
}

export interface FiltroBusqueda {
  idioma?: string;
  texto?: string;
  ingredientes?: string[];
  sin_alergenos?: string[];
  sin_ingredientes?: string[];
  max_minutos?: number;
  vegetariana?: boolean;
  vegana?: boolean;
  categoria?: string;
  pais?: string;
  solo_probadas?: boolean;
}

export function filtrar(recetas: RecetaDatos[], f: FiltroBusqueda): RecetaDatos[] {
  const texto = f.texto ? palabras(f.texto) : [];
  const sinAlergenos = (f.sin_alergenos ?? []).map(idAlergeno);
  return recetas.filter((r) => {
    const pajar = palabras(
      [r.titulo, r.descripcion, r.categoria, r.region ?? "", r.pais ?? "", ...r.etiquetas, ...r.ingredientes.map((i) => i.nombre)].join(" "),
    );
    if (texto.length && !texto.every((w) => pajar.some((p) => p.startsWith(w)))) return false;
    if (f.ingredientes?.length && !f.ingredientes.every((b) => r.ingredientes.some((i) => coincide(i.nombre, b)))) return false;
    if (f.sin_ingredientes?.some((b) => r.ingredientes.some((i) => coincide(i.nombre, b)))) return false;
    if (sinAlergenos.some((a) => r.alergenos.includes(a))) return false;
    if (f.max_minutos && r.tiempo.activo > f.max_minutos) return false;
    const et = r.etiquetas.map(normalizar);
    if (f.vegana && !et.some((e) => e === "vegana" || e === "vegan")) return false;
    if (f.vegetariana && !et.some((e) => ["vegetariana", "vegana", "vegetarian", "vegan"].includes(e))) return false;
    if (f.categoria && normalizar(r.categoria) !== normalizar(f.categoria)) return false;
    if (f.pais && normalizar(r.pais ?? "") !== normalizar(f.pais)) return false;
    if (f.solo_probadas && !r.cocinada_por.length) return false;
    if (f.idioma && r.idioma !== f.idioma) return false;
    // Sin idioma pedido, una receta traducida sale una sola vez (en español).
    if (!f.idioma && r.idioma !== "es" && recetas.some((x) => x.slug === r.slug && x.idioma === "es")) return false;
    return true;
  });
}

export function resumen(r: RecetaDatos) {
  return {
    slug: r.slug,
    idioma: r.idioma,
    titulo: r.titulo,
    descripcion: r.descripcion,
    raciones: r.raciones,
    minutos_en_cocina: r.tiempo.activo,
    minutos_de_espera: r.tiempo.reposo,
    dificultad: r.dificultad,
    categoria: r.categoria,
    origen: origenTexto(r.region, r.pais),
    etiquetas: r.etiquetas,
    alergenos: r.alergenos,
    tests: r.cocinada_por.length,
  };
}

/** Adaptador: datos JSON → Receta mínima para reutilizar escalar() y listaCompra() de la CLI. */
export function comoReceta(r: RecetaDatos): Receta {
  return {
    ruta: r.ruta,
    slug: r.slug,
    idioma: r.idioma,
    crudo: {},
    descripcion: r.descripcion,
    utensilios: r.utensilios,
    notas: r.notas,
    problemas: [],
    pasos: r.pasos.map((p, n) => ({ texto: p.texto, linea: n, minutos: p.minutos ?? undefined, temperaturas: p.temperaturas })),
    meta: {
      titulo: r.titulo,
      raciones: r.raciones,
      tiempo: { preparacion: r.tiempo.preparacion, coccion: r.tiempo.coccion, reposo: r.tiempo.reposo },
      dificultad: r.dificultad,
      categoria: r.categoria,
      region: r.region ?? undefined,
      pais: r.pais ?? undefined,
      etiquetas: r.etiquetas,
      autor: r.autor,
      cocinadaPor: r.cocinada_por,
      referencias: r.referencias ?? [],
    },
    ingredientes: r.ingredientes.map((i, n) => ({
      cantidad: i.cantidad,
      unidad: i.unidad,
      nombre: i.nombre,
      cantidadTexto: String(i.cantidad),
      fijo: i.fijo,
      grupo: i.grupo ?? undefined,
      linea: n,
    })),
  };
}

/** Receta (escalada si se pide) como Markdown legible por un modelo y por una persona, en su idioma. */
export function recetaMarkdown(r: RecetaDatos, raciones?: number): string {
  const escalada = raciones && raciones !== r.raciones;
  const rec = escalada ? escalar(comoReceta(r), raciones) : comoReceta(r);
  const t = (es: string, en: string) => (r.idioma === "en" ? en : es);
  const referencias = r.referencias?.length ?? 0;
  const lineas = [
    `# ${r.titulo}`,
    "",
    r.descripcion,
    "",
    `- ${t("Raciones", "Servings")}: ${rec.meta.raciones}${escalada ? t(` (la receta es para ${r.raciones}; los tiempos no cambian)`, ` (the recipe serves ${r.raciones}; times stay the same)`) : ""}`,
    `- ${t("Tiempo", "Time")}: ${r.tiempo.preparacion} min ${t("de preparación", "prep")} + ${r.tiempo.coccion} min ${t("de cocción", "cooking")}${r.tiempo.reposo ? ` + ${r.tiempo.reposo} min ${t("de reposo", "resting")}` : ""}`,
    `- ${t("Dificultad", "Difficulty")}: ${r.dificultad}/5 · ${origenTexto(r.region, r.pais)}`,
    `- ${t("Alérgenos (por palabras clave)", "Allergens (keyword-based)")}: ${r.alergenos.length ? r.alergenos.join(", ") : t("ninguno detectado", "none detected")}`,
    ...(referencias ? [`- ${t(`Contrastada con ${referencias} recetas publicadas`, `Checked against ${referencias} published recipes`)}`] : []),
    `- Tests: ${
      r.cocinada_por.length
        ? t(`cocinada con estas cantidades por ${r.cocinada_por.map((u) => "@" + u).join(", ")}`, `cooked with these amounts by ${r.cocinada_por.map((u) => "@" + u).join(", ")}`)
        : t("esperando su primer test (nadie la ha cocinado aún con estas cantidades)", "waiting for its first test (nobody has cooked it with these amounts yet)")
    }`,
    "",
    `## ${t("Ingredientes", "Ingredients")}`,
    "",
    ...rec.ingredientes.map((i) => `- ${formatoCantidad(i, r.idioma)} ${i.nombre}${i.fijo ? t(" (no cambia con las raciones)", " (doesn't scale)") : ""}`),
    "",
  ];
  if (r.utensilios.length) lineas.push(`## ${t("Utensilios", "Equipment")}`, "", ...r.utensilios.map((u) => `- ${u}`), "");
  lineas.push(`## ${t("Pasos", "Steps")}`, "", ...r.pasos.map((p, n) => `${n + 1}. ${p.texto}`), "");
  if (r.notas) lineas.push(`## ${t("Notas", "Notes")}`, "", r.notas, "");
  lineas.push(`${t("Licencia", "License")} CC0 · https://github.com/alex00010/quecocino/blob/main/${r.ruta}`);
  return lineas.join("\n");
}

/** Comprueba una receta escrita por el usuario o por el asistente: errores, avisos y arreglos. */
export function revisar(texto: string, idioma?: "es" | "en") {
  // La ruta solo sirve para el nombre de archivo y como pista de idioma.
  const ruta = idioma === "en" ? "recetas/en/receta.md" : "recetas/es/receta.md";
  const receta = leerReceta(texto, ruta);
  const problemas: Problema[] = lint(receta).filter((p) => p.regla !== "nombre-archivo");
  const { texto: arreglado, cambios, sugerencias } = arreglar(texto, ruta);
  return {
    idioma: receta.idioma,
    pasa: !problemas.some((p) => p.gravedad === "error"),
    problemas: problemas.map(({ linea, gravedad, regla, mensaje }) => ({ linea, gravedad, regla, mensaje })),
    arreglos_automaticos: cambios.map(({ linea, despues, nota }) => ({ linea, queda: despues.trim(), por_que: nota })),
    propuestas: sugerencias.map(({ linea, antes, despues, nota }) => ({ linea, antes: antes.trim(), propuesta: despues.trim(), comprobar: nota })),
    texto_arreglado: cambios.length ? arreglado : undefined,
  };
}

export interface Sugerencia {
  slug: string;
  titulo: string;
  tienes: string[];
  te_falta: string[];
  cobertura: number;
}

/** Ordena las recetas por lo poco que te falta, dada tu despensa. Ignora sal, agua y aceite. */
export function queCocino(recetas: RecetaDatos[], despensa: string[], maxFaltan = 3): Sugerencia[] {
  const out: Sugerencia[] = [];
  for (const r of recetas) {
    const necesarios = r.ingredientes.filter((i) => !esBasico(i.nombre));
    if (!necesarios.length) continue;
    const tienes: string[] = [];
    const falta: string[] = [];
    for (const i of necesarios) (despensa.some((d) => coincide(i.nombre, d)) ? tienes : falta).push(i.nombre);
    if (!tienes.length || falta.length > maxFaltan) continue;
    out.push({ slug: r.slug, titulo: r.titulo, tienes, te_falta: falta, cobertura: Math.round((tienes.length / necesarios.length) * 100) });
  }
  return out.sort((a, b) => a.te_falta.length - b.te_falta.length || b.cobertura - a.cobertura);
}

export function sumarCompra(recetas: RecetaDatos[], pedidos: { slug: string; raciones?: number; idioma?: string }[]) {
  const encontrados = pedidos.map((p) => {
    const r = porSlug(recetas, p.slug, p.idioma);
    if (!r) throw new Error(`No existe la receta «${p.slug}». Usa buscar_recetas para ver los slugs.`);
    return { receta: comoReceta(r), raciones: p.raciones };
  });
  const idioma = encontrados.length && encontrados.every((e) => e.receta.idioma === "en") ? "en" : "es";
  return listaCompra(encontrados).map((l) => ({ ...l, texto: `${formatoCantidad(l, idioma)} ${l.nombre}` }));
}

/** Menú de N días con platos distintos (sin postres, salsas ni bebidas). Determinista. */
export function menu(recetas: RecetaDatos[], dias: number, filtro: FiltroBusqueda = {}): RecetaDatos[] {
  const NO = new Set([
    "entrantes y tapas", "salsas", "postres y dulces", "desayunos", "bebidas", "conservas",
    "starters and tapas", "sauces", "desserts and sweets", "breakfast", "drinks", "preserves",
  ]);
  const candidatas = filtrar(recetas, filtro).filter((r) => !NO.has(normalizar(r.categoria)));
  // Alterna categorías para que no salgan tres legumbres seguidas.
  const porCategoria = new Map<string, RecetaDatos[]>();
  for (const r of candidatas) porCategoria.set(r.categoria, [...(porCategoria.get(r.categoria) ?? []), r]);
  const colas = [...porCategoria.values()];
  const out: RecetaDatos[] = [];
  for (let i = 0; out.length < Math.min(dias, candidatas.length); i++) {
    const cola = colas[i % colas.length];
    const r = cola.shift();
    if (r) out.push(r);
  }
  return out;
}
