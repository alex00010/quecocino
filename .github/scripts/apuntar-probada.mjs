// Lo usa .github/workflows/probada.yml: cuando el mantenedor pone «aprobada» a un issue «La he cocinado»
// que dice «Tal cual», añade al autor del issue a cocinada_por (o cooked_by) de esa receta.
// Todo lo que viene del issue entra por variables de entorno y se valida aquí; nada se pasa a la shell.
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Secciones de un issue form: «### Etiqueta» seguido de su respuesta. */
export function secciones(cuerpo) {
  const out = new Map();
  const partes = cuerpo.replace(/\r/g, "").split(/^### +/m).slice(1);
  for (const p of partes) {
    const i = p.indexOf("\n");
    const titulo = (i < 0 ? p : p.slice(0, i)).trim();
    out.set(titulo, (i < 0 ? "" : p.slice(i + 1)).trim());
  }
  return out;
}

function buscar(sec, empieza) {
  for (const [k, v] of sec) if (k.startsWith(empieza)) return v;
  return undefined;
}

const RUTA = /recetas\/(?:es|en)\/[a-z0-9]+(?:-[a-z0-9]+)*\.md/;
const USUARIO = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** La ruta de la receta: la que va entre paréntesis o, si no está, la del archivo cuyo título coincide. */
export function rutaReceta(texto, raiz) {
  const m = RUTA.exec(texto ?? "");
  if (m) return existsSync(join(raiz, m[0])) ? m[0] : undefined;
  const buscado = (texto ?? "").trim().toLowerCase();
  if (!buscado) return undefined;
  for (const idioma of ["es", "en"]) {
    const dir = join(raiz, "recetas", idioma);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".md"))) {
      const t = /^(?:titulo|title):\s*"?(.+?)"?\s*$/m.exec(readFileSync(join(dir, f), "utf8"))?.[1];
      if (t && t.trim().toLowerCase() === buscado) return `recetas/${idioma}/${f}`;
    }
  }
  return undefined;
}

/** Añade `usuario` a cocinada_por / cooked_by. Devuelve el texto nuevo, o null si ya estaba. */
export function anadirCocinero(texto, usuario) {
  const fin = texto.indexOf("\n---", 4);
  if (!texto.startsWith("---") || fin < 0) throw new Error("La receta no tiene bloque de datos.");
  const cabeza = texto.slice(0, fin);
  const resto = texto.slice(fin);
  const enLinea = /^((?:cocinada_por|cooked_by):[ \t]*)\[([^\]\n]*)\][ \t]*$/m.exec(cabeza);
  if (enLinea) {
    const lista = enLinea[2].split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    if (lista.some((x) => x.toLowerCase() === usuario.toLowerCase())) return null;
    const nueva = `${enLinea[1]}[${[...lista, usuario].join(", ")}]`;
    return cabeza.slice(0, enLinea.index) + nueva + cabeza.slice(enLinea.index + enLinea[0].length) + resto;
  }
  const bloque = /^(?:cocinada_por|cooked_by):[ \t]*\n((?:[ \t]+-[ \t]*.*\n?)*)/m.exec(cabeza + "\n");
  if (bloque) {
    const items = bloque[1].split("\n").map((l) => l.replace(/^[ \t]+-[ \t]*/, "").trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    if (items.some((x) => x.toLowerCase() === usuario.toLowerCase())) return null;
    const sangria = /^([ \t]+)-/.exec(bloque[1])?.[1] ?? "  ";
    const pos = bloque.index + bloque[0].length;
    const linea = `${sangria}- ${usuario}\n`;
    const conNueva = (cabeza + "\n").slice(0, pos) + linea + (cabeza + "\n").slice(pos);
    return conNueva.replace(/\n$/, "") + resto;
  }
  throw new Error("La receta no tiene cocinada_por ni cooked_by.");
}

/** Decide qué hacer con un issue. */
export function decidir({ cuerpo, usuario, raiz }) {
  if (!USUARIO.test(usuario ?? "")) return { ok: false, motivo: "el usuario del issue no es un usuario normal de GitHub" };
  const sec = secciones(cuerpo ?? "");
  const resultado = buscar(sec, "¿Cómo salió?") ?? "";
  if (!/^Tal cual\b/.test(resultado)) return { ok: false, motivo: "el formulario no dice «Tal cual, salió bien»" };
  const permiso = buscar(sec, "Tu nombre en la receta") ?? "";
  if (!/^- \[[xX]\] /m.test(permiso)) return { ok: false, motivo: "no está marcada la casilla de aparecer en la receta" };
  const ruta = rutaReceta(buscar(sec, "Receta") ?? "", raiz);
  if (!ruta) return { ok: false, motivo: "no encuentro la receta del campo «Receta»" };
  // Por si acaso: la ruta tiene que quedar dentro de recetas/.
  const abs = resolve(raiz, ruta);
  if (!abs.startsWith(resolve(raiz, "recetas") + sep)) return { ok: false, motivo: "ruta de receta no válida" };
  const nuevo = anadirCocinero(readFileSync(abs, "utf8"), usuario);
  if (nuevo === null) return { ok: false, motivo: `@${usuario} ya está en la receta` };
  return { ok: true, ruta, nuevo, titulo: /^(?:titulo|title):\s*"?(.+?)"?\s*$/m.exec(nuevo)?.[1] ?? ruta };
}

function principal() {
  const e = process.env;
  const raiz = process.cwd();
  const numero = String(e.NUMERO ?? "");
  if (!/^\d+$/.test(numero)) throw new Error("NUMERO no válido");
  const usuarioId = /^\d+$/.test(e.USUARIO_ID ?? "") ? e.USUARIO_ID : "";
  const tmp = e.RUNNER_TEMP ?? raiz;
  const salida = (k, v) => e.GITHUB_OUTPUT && appendFileSync(e.GITHUB_OUTPUT, `${k}=${v}\n`);
  const d = decidir({ cuerpo: e.CUERPO, usuario: e.USUARIO, raiz });
  if (!d.ok) {
    writeFileSync(join(tmp, "comentario.md"), `No he podido apuntarlo solo: ${d.motivo}. Si hay que añadirlo, se hace a mano (ver CONTRIBUTING, «Para quien mantiene el repo»).\n`);
    salida("comentar", "1");
    return;
  }
  writeFileSync(join(raiz, d.ruta), d.nuevo);
  const rama = `probada/issue-${numero}`;
  const coautor = usuarioId ? `\n\nCo-authored-by: ${e.USUARIO} <${usuarioId}+${e.USUARIO}@users.noreply.github.com>` : "";
  writeFileSync(join(tmp, "mensaje.txt"), `${d.titulo}: probada por @${e.USUARIO}\n\nCloses #${numero}${coautor}\n`);
  const cuerpoPr = `Closes #${numero}\n\n- [x] **Cocinada tal cual**: la he hecho con las cantidades y los tiempos exactos del archivo y ha salido bien.\n\nAñade a @${e.USUARIO} a la receta, según su formulario «La he cocinado».`;
  const url = `https://github.com/${e.GITHUB_REPOSITORY}/compare/${encodeURIComponent(e.RAMA_BASE || "main")}...${rama}?expand=1&title=${encodeURIComponent(`${d.titulo}: probada por @${e.USUARIO}`)}&body=${encodeURIComponent(cuerpoPr)}`;
  writeFileSync(join(tmp, "comentario.md"), `Gracias por cocinarla, @${e.USUARIO}. Tu nombre ya está preparado en \`${d.ruta}\`; aparecerá en la web en cuanto se acepte el cambio.\n\nPara quien mantiene el repo: [abrir el pull request](${url}).\n`);
  salida("ruta", d.ruta);
  salida("rama", rama);
  salida("comentar", "1");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
