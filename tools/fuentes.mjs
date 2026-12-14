// Lee el título de cada fuente de `referencias:` y lo guarda en recetas/fuentes.json (URL → título).
// La web lo usa para enseñar «Directo al Paladar · Tortilla de patatas…» en vez de la URL.
// Avisa de las que parecen rotas: páginas «no encontrada», 404 o que no responden.
// Uso: npm run fuentes   (desde tools/)
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RECETAS = join(dirname(fileURLToPath(import.meta.url)), "..", "recetas");
const SALIDA = join(RECETAS, "fuentes.json");
const ROTA = /no (se ha )?encontrad|not found|\b404\b|\berror\b|page introuvable|security verification|just a moment/i;

const urls = new Set();
for (const d of ["es", "en"]) {
  const dir = join(RECETAS, d);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".md"))) {
    const fm = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(dir, f), "utf8"))?.[1] ?? "";
    const bloque = /^referencias:\n((?:\s+-\s+.+\n?)+)/m.exec(fm)?.[1] ?? "";
    for (const m of bloque.matchAll(/-\s+(https?:\/\/\S+)/g)) urls.add(m[1]);
  }
}

const anterior = existsSync(SALIDA) ? JSON.parse(readFileSync(SALIDA, "utf8")) : {};
const entidades = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

async function titulo(u) {
  const r = await fetch(u, {
    signal: AbortSignal.timeout(20000),
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36", "accept-language": "es-ES,es;q=0.9,en;q=0.5" },
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const h = await r.text();
  const og =
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i.exec(h)?.[1] ??
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title/i.exec(h)?.[1];
  const t = og ?? /<title[^>]*>([^<]+)/i.exec(h)?.[1];
  return t ? entidades(t).replace(/\s+/g, " ").trim() : undefined;
}

const nuevo = {};
const avisos = [];
// De una en una: pidiéndolas a la vez, algunas webs devolvían la página de otra petición.
for (const u of [...urls]) {
  await (async () => {
    try {
      const t = await titulo(u);
      if (t && ROTA.test(t)) avisos.push(`¿rota? «${t}»  ${u}`);
      else if (t) nuevo[u] = t;
      else if (anterior[u]) nuevo[u] = anterior[u];
    } catch (e) {
      // Muchas webs bloquean robots: se conserva el título que ya hubiera.
      if (anterior[u]) nuevo[u] = anterior[u];
      avisos.push(`sin respuesta (${e.message}): ${u}`);
    }
  })();
}
const ordenado = Object.fromEntries(Object.entries(nuevo).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(SALIDA, JSON.stringify(ordenado, null, 2) + "\n");
console.log(`${Object.keys(ordenado).length} de ${urls.size} fuentes con título en recetas/fuentes.json`);
if (avisos.length) console.log(avisos.sort().join("\n"));
