/**
 * Origen para mostrar, siempre con el país delante: «España · Andalucía», «Perú · Lima».
 * Si la región es todo el país («Toda España», «All of Spain») o ya lo nombra («Centro de México»), queda el país solo.
 */
export function origenTexto(region?: string | null, pais?: string | null): string {
  const r = region?.trim() ?? "";
  const p = pais?.trim() ?? "";
  if (!p) return r;
  if (!r || r === p || /^(tod[oa]s?\b|all of\b)/i.test(r) || r.includes(p)) return p;
  return `${p} · ${r}`;
}
