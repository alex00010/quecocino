/** Modelo de datos de una receta ya leída del Markdown. */

export type Idioma = "es" | "en";

/** Unidades admitidas en la tabla de ingredientes, ya normalizadas. Lista cerrada: «pcs» se lee como «ud». */
export type Unidad = "g" | "kg" | "ml" | "l" | "ud";

export interface Ingrediente {
  cantidad: number;
  unidad: Unidad;
  nombre: string;
  /** Texto de la celda «Cantidad» tal cual (para mensajes). */
  cantidadTexto: string;
  /** No se escala al cambiar las raciones (p. ej. 1 hoja de laurel). */
  fijo: boolean;
  /** Subtítulo «### Para la salsa» bajo el que aparece, si lo hay. */
  grupo?: string;
  linea: number;
}

export interface Paso {
  texto: string;
  linea: number;
  /** Minutos que el paso declara (suma de todos los tiempos que menciona). */
  minutos?: number;
  /** Temperaturas en °C que menciona. */
  temperaturas: number[];
  /** Cada duración del paso por separado (para los temporizadores). */
  duraciones?: number[];
}

export interface Tiempo {
  preparacion: number;
  coccion: number;
  reposo: number;
}

export interface Meta {
  titulo: string;
  raciones: number;
  tiempo: Tiempo;
  dificultad: number;
  categoria: string;
  region?: string;
  pais?: string;
  etiquetas: string[];
  autor: string;
  cocinadaPor: string[];
  inspiracion?: string;
  /** Recetas publicadas con las que se han contrastado cantidades y tiempos (URL). */
  referencias: string[];
}

export interface Receta {
  ruta: string;
  slug: string;
  idioma: Idioma;
  meta: Meta;
  /** Front matter crudo, para que el linter compruebe claves. */
  crudo: Record<string, unknown>;
  descripcion: string;
  ingredientes: Ingrediente[];
  utensilios: string[];
  pasos: Paso[];
  notas: string;
  /** Problemas de estructura encontrados al leer (el linter los convierte en errores). */
  problemas: Problema[];
}

export type Gravedad = "error" | "aviso";

export interface Problema {
  regla: string;
  gravedad: Gravedad;
  mensaje: string;
  linea: number;
  /** Arreglo sugerido, si lo hay. */
  arreglo?: string;
}
