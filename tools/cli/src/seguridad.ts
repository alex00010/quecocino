/**
 * Notas de seguridad alimentaria. Informativas: nunca rompen la CI.
 * Fuentes: FSIS (USDA), AESAN y el RD 1021/2022.
 */
import { sinAcentos } from "./alergenos.js";
import type { Receta } from "./tipos.js";

export interface NotaSeguridad {
  id: string;
  es: string;
  en: string;
}

interface Regla extends NotaSeguridad {
  /** Se busca en ingredientes y pasos (sin acentos). */
  si: RegExp;
  /** Si además aparece esto, la nota no aplica. */
  salvo?: RegExp;
  /** Se borra antes de buscar: menciones que no son el alimento crudo («caldo de pollo»). */
  quitar?: RegExp;
}

const REGLAS: Regla[] = [
  {
    id: "aves-74",
    si: /\b(pollo|pavo|pato|gallina|codorniz|chicken|turkey|duck)\b/,
    // El caldo o la grasa ya vienen cocinados: no hay pieza que cocer.
    quitar: /\b(caldo|fondo|pastilla|grasa|manteca|chicken|duck) de (pollo|pavo|pato|gallina|ave)\b|\b(chicken|turkey|duck) (stock|broth|fat|bouillon)\b/g,
    es: "Aves: 74 °C en el centro de la pieza.",
    en: "Poultry: 74 °C (165 °F) at the centre.",
  },
  {
    id: "picada-71",
    si: /\b(carne picada|albondigas?|hamburguesas?|minced|ground (beef|pork|meat)|meatballs?)\b/,
    es: "Carne picada: 71 °C en el centro, sin partes rosadas.",
    en: "Minced meat: 71 °C (160 °F) at the centre, no pink.",
  },
  {
    id: "pescado-crudo",
    si: /\b(ceviche|tiradito|sushi|carpaccio de (atun|salmon|pescado)|boquerones en vinagre|leche de tigre|(pescado|salmon|atun) crudo)\b/,
    es: "Pescado crudo o marinado: congélalo antes (anisakis): al menos 5 días en un congelador doméstico de tres estrellas (−18 °C), o compra pescado ya congelado.",
    en: "Raw or cured fish: freeze it first (anisakis): at least 5 days in a three-star home freezer (−18 °C), or buy it frozen.",
  },
  {
    id: "huevo-crudo",
    si: /\b(mayonesa casera|alioli|tiramisu|mousse|merengue sin cocer|ponche|zabaione|homemade mayonnaise)\b/,
    salvo: /\bpasteurizad/,
    es: "Lleva huevo crudo: usa huevo pasteurizado si comen niños, embarazadas, mayores o personas inmunodeprimidas; guárdalo en la nevera y tómalo en 24 h.",
    en: "Contains raw egg: use pasteurised egg for children, pregnant women, the elderly or immunocompromised people; refrigerate and eat within 24 h.",
  },
  {
    id: "arroz-sobras",
    si: /\b(arroz|rice)\b/,
    es: "Arroz cocido: si sobra, enfríalo rápido, guárdalo por debajo de 5 °C, tómalo en 24 h y recaliéntalo a más de 70 °C.",
    en: "Cooked rice: cool leftovers fast, keep below 5 °C, eat within 24 h and reheat above 70 °C.",
  },
  {
    id: "alubias-crudas",
    si: /\b(alubias?|judias secas|frijoles?|porotos?|habichuelas|fabes|kidney beans)\b/,
    salvo: /\b(cocid[oa]s?|de bote|en conserva|canned|cooked)\b/,
    es: "Legumbre seca: tiene que hervir al menos 10 min; no la cocines solo a fuego muy bajo desde cruda.",
    en: "Dried beans: boil for at least 10 min; don't cook them from raw only at a low simmer.",
  },
  {
    id: "miel-bebes",
    si: /\b(miel|honey)\b/,
    es: "Miel: no se da a menores de 12 meses.",
    en: "Honey: not for babies under 12 months.",
  },
];

export function notasSeguridad(r: Receta): NotaSeguridad[] {
  const texto = sinAcentos(
    [r.meta.titulo, ...r.ingredientes.map((i) => i.nombre), ...r.pasos.map((p) => p.texto)].join(" \n "),
  );
  return REGLAS.filter((x) => {
    const t = x.quitar ? texto.replace(x.quitar, " ") : texto;
    return x.si.test(t) && !(x.salvo && x.salvo.test(t));
  }).map(({ id, es, en }) => ({
    id,
    es,
    en,
  }));
}
