// quecocino: escalador, filtros, modo cocina, temporizadores y lista de la compra. Sin dependencias.
import { escalarIngrediente, formatoCantidad } from "./js/escala.js";
import { listaCompra } from "./js/compra.js";

const raiz = new URL(".", import.meta.url);
const idioma = document.documentElement.lang === "en" ? "en" : "es";
const TX = {
  es: {
    anadida: (n) => `Añadida (${n} raciones). Ver la lista`,
    modoCocina: "Modo cocina",
    salirCocina: "Salir del modo cocina",
    enlaceCopiado: "Enlace copiado",
    copiada: "Lista copiada",
    noCopiar: "No se pudo copiar",
    quitar: "quitar",
    raciones: (n) => `${n} raciones`,
    deTotal: (n, t) => `${n} de ${t}`,
    paso: (n) => `paso ${n}`,
    pasoDe: (n, t) => `Paso ${n} de ${t}`,
    listo: "listo",
    quitarTemporizador: "Quitar temporizador",
    noCarga: "No se pudieron cargar las recetas. Si estás sin conexión, abre la lista con conexión una vez.",
    tituloListo: (e) => `Listo: ${e}`,
    notificacion: "Temporizador terminado",
  },
  en: {
    anadida: (n) => `Added (${n} servings). See the list`,
    modoCocina: "Cooking mode",
    salirCocina: "Leave cooking mode",
    enlaceCopiado: "Link copied",
    copiada: "List copied",
    noCopiar: "Could not copy",
    quitar: "remove",
    raciones: (n) => `${n} servings`,
    deTotal: (n, t) => `${n} of ${t}`,
    paso: (n) => `step ${n}`,
    pasoDe: (n, t) => `Step ${n} of ${t}`,
    listo: "done",
    quitarTemporizador: "Remove timer",
    noCarga: "Could not load the recipes. If you are offline, open the list once while online.",
    tituloListo: (e) => `Done: ${e}`,
    notificacion: "Timer finished",
  },
}[idioma];

const SVG = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const IC_CHECK = SVG('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const IC_CERRAR = SVG('<path d="M7 7l10 10M17 7L7 17"/>');
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)");

function leer(clave, porDefecto) {
  try {
    const v = JSON.parse(localStorage.getItem(clave) || "null");
    return v ?? porDefecto;
  } catch {
    return porDefecto;
  }
}
function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* modo privado: dura lo que la página */
  }
}

// ---------- Lista de la compra (contador de la barra)
const CLAVE_COMPRA = "quecocino-compra";
const leerLista = () => {
  const v = leer(CLAVE_COMPRA, []);
  return Array.isArray(v) ? v : [];
};
function guardarLista(l) {
  guardar(CLAVE_COMPRA, l);
  pintarContador();
}
function pintarContador() {
  const n = leerLista().length;
  for (const el of document.querySelectorAll("[data-contador]")) {
    el.textContent = String(n);
    el.hidden = n === 0;
  }
}

// ---------- Receta: escalador y «añadir a la compra»
function iniciarReceta(art) {
  const base = Number(art.dataset.raciones);
  const idiomaReceta = art.dataset.idioma === "en" ? "en" : "es";
  let raciones = base;
  const valor = art.querySelector("[data-raciones-valor]");
  const nota = art.querySelector("[data-nota-escala]");
  const filas = [...art.querySelectorAll("tr[data-cantidad]")];
  const vivas = [...art.querySelectorAll("span.q")];
  const pintar = () => {
    valor.textContent = String(raciones);
    const factor = raciones / base;
    for (const tr of filas) {
      // Sin nombre: las cifras del nombre ya escalan aparte (span.q).
      const ing = { cantidad: Number(tr.dataset.cantidad), unidad: tr.dataset.unidad, fijo: tr.dataset.fijo === "1", nombre: "" };
      if (Number.isNaN(ing.cantidad)) continue;
      tr.querySelector(".cant").textContent = formatoCantidad(escalarIngrediente(ing, factor), idiomaReceta);
    }
    // Las cantidades escritas dentro de los pasos y de los paréntesis también escalan.
    for (const q of vivas) {
      const ing = { cantidad: Number(q.dataset.q), unidad: q.dataset.u, fijo: false, nombre: "" };
      q.textContent = formatoCantidad(escalarIngrediente(ing, factor), idiomaReceta);
      q.classList.toggle("escalada", factor !== 1);
    }
    nota.hidden = raciones === base;
  };
  art.querySelector("[data-menos]").addEventListener("click", () => {
    if (raciones > 1) raciones--;
    pintar();
  });
  art.querySelector("[data-mas]").addEventListener("click", () => {
    if (raciones < 100) raciones++;
    pintar();
  });
  const boton = art.querySelector("[data-anadir-compra]");
  let anadida = false;
  boton.addEventListener("click", () => {
    if (anadida) {
      location.href = new URL(idioma === "en" ? "en/shopping.html" : "compra.html", raiz).href;
      return;
    }
    const lista = leerLista().filter((x) => !(x.slug === art.dataset.slug && x.idioma === idiomaReceta));
    lista.push({ slug: art.dataset.slug, idioma: idiomaReceta, raciones, titulo: art.dataset.titulo });
    guardarLista(lista);
    anadida = true;
    boton.innerHTML = `${IC_CHECK}<span>${TX.anadida(raciones)}</span>`;
  });
}

// ---------- Tachar ingredientes y pasos
function marcarPaso(li, hecho = !li.classList.contains("hecho")) {
  li.classList.toggle("hecho", hecho);
  li.querySelector(".num")?.setAttribute("aria-pressed", String(hecho));
}
function iniciarTachado(art) {
  for (const tr of art.querySelectorAll("table.ingredientes tr")) {
    const casilla = tr.querySelector("input[type=checkbox]");
    if (!casilla) continue;
    casilla.addEventListener("change", () => tr.classList.toggle("hecho", casilla.checked));
    tr.addEventListener("click", (e) => {
      if (e.target === casilla || e.target.closest("a")) return;
      casilla.checked = !casilla.checked;
      tr.classList.toggle("hecho", casilla.checked);
    });
  }
  for (const li of art.querySelectorAll("ol.pasos > li")) {
    li.querySelector(".num")?.addEventListener("click", () => marcarPaso(li));
    li.addEventListener("click", (e) => {
      if (e.target.closest("button, a")) return;
      if (getSelection()?.toString()) return; // seleccionar texto no tacha
      marcarPaso(li);
    });
  }
}

// ---------- Pantalla encendida (Wake Lock): en modo cocina y mientras corre un temporizador
const motivosPantalla = new Set();
let candado = null;
async function pantalla(motivo, si) {
  if (si) motivosPantalla.add(motivo);
  else motivosPantalla.delete(motivo);
  try {
    if (motivosPantalla.size && !candado && "wakeLock" in navigator) {
      candado = await navigator.wakeLock.request("screen");
      candado.addEventListener("release", () => (candado = null));
    } else if (!motivosPantalla.size && candado) {
      await candado.release();
      candado = null;
    }
  } catch {
    candado = null; // batería baja o navegador sin soporte: todo sigue funcionando
  }
}
// Al volver a la pestaña el navegador suelta el bloqueo: se pide otra vez.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && motivosPantalla.size) pantalla([...motivosPantalla][0], true);
});

// ---------- Modo cocina: el paso actual destacado, lo demás escondido y con teclado
function iniciarModoCocina(art, boton) {
  const nota = document.querySelector("[data-modo-cocina-nota]");
  const barra = art.querySelector("[data-navegar]");
  const rotulo = art.querySelector("[data-paso-actual]");
  const pasos = [...art.querySelectorAll("ol.pasos > li")];
  let actual = 0;
  const activo = () => document.body.classList.contains("cocinando");
  const ir = (n, enfocar = true) => {
    if (!pasos.length) return;
    actual = Math.max(0, Math.min(pasos.length - 1, n));
    pasos.forEach((li, i) => li.classList.toggle("actual", i === actual && activo()));
    rotulo.textContent = TX.pasoDe(actual + 1, pasos.length);
    if (enfocar && activo()) {
      pasos[actual].scrollIntoView({ block: "center", behavior: sinMovimiento.matches ? "auto" : "smooth" });
    }
  };
  const etiqueta = (encender) => {
    boton.querySelector("span").textContent = encender ? TX.salirCocina : TX.modoCocina;
  };
  const aplicar = (encender, enfocar = true) => {
    document.body.classList.toggle("cocinando", encender);
    boton.setAttribute("aria-pressed", String(encender));
    etiqueta(encender);
    if (nota) nota.hidden = !encender;
    if (barra) barra.hidden = !encender;
    try {
      sessionStorage.setItem("quecocino-cocina", encender ? "1" : "");
    } catch {
      /* sin almacenamiento */
    }
    pantalla("cocina", encender);
    const primero = pasos.findIndex((li) => !li.classList.contains("hecho"));
    ir(primero < 0 ? 0 : primero, enfocar && encender);
  };
  boton.addEventListener("click", () => aplicar(!activo()));
  art.querySelector("[data-anterior]")?.addEventListener("click", () => ir(actual - 1));
  art.querySelector("[data-siguiente]")?.addEventListener("click", () => {
    marcarPaso(pasos[actual], true);
    ir(actual + 1);
  });
  pasos.forEach((li, i) => li.addEventListener("click", () => activo() && ir(i, false)));
  document.addEventListener("keydown", (e) => {
    if (!activo() || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.("input, select, textarea")) return;
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowRight" || k === "j" || k === "PageDown") ir(actual + 1);
    else if (k === "ArrowUp" || k === "ArrowLeft" || k === "k" || k === "PageUp") ir(actual - 1);
    else if ((k === " " || k === "Enter") && !e.target.closest?.("button, a")) marcarPaso(pasos[actual]);
    else if (k === "t" || k === "T") pasos[actual]?.querySelector("[data-temporizador]")?.click();
    else if (k === "Escape") aplicar(false);
    else return;
    e.preventDefault();
  });
  try {
    if (sessionStorage.getItem("quecocino-cocina") === "1") aplicar(true, false);
  } catch {
    /* sin almacenamiento */
  }
}

// ---------- Temporizadores: sobreviven a recargar (se guarda la hora de fin) y avisan
const CLAVE_TEMP = "quecocino-temporizadores";
let audio = null;
// El audio se crea al tocar un temporizador (en iPhone solo suena si nace de un toque).
function prepararAudio() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
  } catch {
    audio = null;
  }
}
function pitar() {
  try {
    if (audio && audio.state === "running")
      for (let i = 0; i < 3; i++) {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.frequency.value = 880;
        o.connect(g);
        g.connect(audio.destination);
        const t = audio.currentTime + i * 0.6;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
        o.start(t);
        o.stop(t + 0.45);
      }
  } catch {
    /* sin audio */
  }
  try {
    navigator.vibrate?.([300, 150, 300, 150, 300]);
  } catch {
    /* sin vibración */
  }
}
async function notificar(texto, url) {
  if (!("Notification" in window) || Notification.permission !== "granted" || document.visibilityState === "visible") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(TX.notificacion, { body: texto, tag: url, data: { url }, icon: new URL("icono-192.png", raiz).href });
    else new Notification(TX.notificacion, { body: texto });
  } catch {
    /* sin notificaciones */
  }
}
function reloj(s) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m}:${String(r).padStart(2, "0")}`;
}
const tituloOriginal = document.title;
function iniciarTemporizadores() {
  const caja = document.querySelector("[data-temporizadores]");
  if (!caja) return { anadir() {} };
  const leerT = () => {
    const v = leer(CLAVE_TEMP, []);
    return Array.isArray(v) ? v : [];
  };
  const guardarT = (l) => guardar(CLAVE_TEMP, l);
  let id = null;
  const pintar = () => {
    const lista = leerT();
    caja.replaceChildren(
      ...lista.map((t) => {
        const el = document.createElement("div");
        el.className = "temporizador";
        el.dataset.id = t.id;
        const a = document.createElement("a");
        a.href = t.url;
        a.className = "etiqueta";
        a.textContent = t.etiqueta;
        const tiempo = document.createElement("span");
        tiempo.className = "tiempo";
        const quitar = document.createElement("button");
        quitar.type = "button";
        quitar.innerHTML = IC_CERRAR;
        quitar.setAttribute("aria-label", TX.quitarTemporizador);
        quitar.addEventListener("click", () => {
          guardarT(leerT().filter((x) => x.id !== t.id));
          document.title = tituloOriginal;
          pintar();
        });
        el.append(a, tiempo, quitar);
        return el;
      }),
    );
    tic();
    clearInterval(id);
    if (lista.length) id = setInterval(tic, 1000);
  };
  const tic = () => {
    const lista = leerT();
    let cambio = false;
    let enMarcha = false;
    for (const t of lista) {
      const el = caja.querySelector(`[data-id="${t.id}"]`);
      if (!el) continue;
      const queda = Math.max(0, Math.round((t.fin - Date.now()) / 1000));
      el.querySelector(".tiempo").textContent = queda ? reloj(queda) : TX.listo;
      el.classList.toggle("listo", !queda);
      if (queda) enMarcha = true;
      if (!queda && !t.avisado) {
        t.avisado = true;
        cambio = true;
        document.title = TX.tituloListo(t.etiqueta);
        pitar();
        notificar(t.etiqueta, t.url);
      }
    }
    if (cambio) guardarT(lista);
    pantalla("temporizador", enMarcha);
  };
  // Otra pestaña ha cambiado los temporizadores.
  addEventListener("storage", (e) => e.key === CLAVE_TEMP && pintar());
  pintar();
  return {
    anadir(segundos, etiqueta, url) {
      prepararAudio();
      if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
      const lista = leerT();
      lista.push({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), fin: Date.now() + segundos * 1000, etiqueta, url });
      guardarT(lista);
      pintar();
    },
  };
}
function iniciarBotonesTemporizador(art, temporizadores) {
  const titulo = art.dataset.titulo.replace(/\s*\(.*\)$/, "");
  for (const b of art.querySelectorAll("[data-temporizador]")) {
    b.addEventListener("click", () => {
      const paso = b.closest("li");
      const numero = paso ? [...paso.parentElement.children].indexOf(paso) + 1 : 0;
      const url = location.pathname + (paso ? `#${paso.id}` : "");
      temporizadores.anadir(Number(b.dataset.temporizador), `${titulo}, ${TX.paso(numero)}`, url);
    });
  }
}

// ---------- Compartir e imprimir
function iniciarCompartir(boton) {
  boton.addEventListener("click", async () => {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url: location.href });
      else {
        await navigator.clipboard.writeText(location.href);
        boton.querySelector("span").textContent = TX.enlaceCopiado;
      }
    } catch {
      /* el usuario canceló */
    }
  });
}

// ---------- Portada: búsqueda y filtros (también desde la URL: ?q=, ?categoria=, ?pais=, ?dieta=)
function normalizar(t) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
function iniciarIndice(rejilla) {
  const tarjetas = [...rejilla.querySelectorAll(".tarjeta")].map((el) => ({ el, texto: normalizar(el.dataset.buscar) }));
  const entrada = document.querySelector("[data-buscar-input]");
  const filtros = [...document.querySelectorAll("[data-filtro]")];
  const resultado = document.querySelector("[data-resultado]");
  const vacio = document.querySelector("[data-sin-resultados]");
  const aplicar = () => {
    const palabras = normalizar(entrada.value).split(/\s+/).filter(Boolean);
    const f = Object.fromEntries(filtros.map((x) => [x.dataset.filtro, x.type === "checkbox" ? x.checked : x.value]));
    let n = 0;
    for (const { el, texto } of tarjetas) {
      const d = el.dataset;
      const ok =
        palabras.every((p) => texto.includes(p)) &&
        (!f.categoria || d.categoria === f.categoria) &&
        (!f.pais || d.pais === f.pais) &&
        (!f.tiempo || Number(d.tiempo) <= Number(f.tiempo)) &&
        (!f.sin || !d.alergenos.split(",").includes(f.sin)) &&
        // Una receta vegana también es vegetariana.
        (!f.dieta || d.dieta === f.dieta || (f.dieta === "vegetariana" && d.dieta === "vegana")) &&
        (!f.probadas || Number(d.probada) > 0);
      el.hidden = !ok;
      if (ok) n++;
    }
    resultado.textContent = `(${n === tarjetas.length ? n : TX.deTotal(n, tarjetas.length)})`;
    if (vacio) vacio.hidden = n > 0;
  };
  entrada.addEventListener("input", aplicar);
  for (const x of filtros) x.addEventListener("change", aplicar);
  document.querySelector("[data-quitar-filtros]")?.addEventListener("click", () => {
    entrada.value = "";
    for (const x of filtros) x.type === "checkbox" ? (x.checked = false) : (x.value = "");
    aplicar();
    entrada.focus();
  });
  const params = new URLSearchParams(location.search);
  if (params.get("q")) entrada.value = params.get("q");
  for (const x of filtros) {
    const v = params.get(x.dataset.filtro);
    if (v && x.tagName === "SELECT" && [...x.options].some((o) => o.value === v)) x.value = v;
  }
  aplicar();
}

// ---------- Página de la lista de la compra
async function iniciarCompra(tabla) {
  const vacia = document.querySelector("[data-compra-vacia]");
  const botones = document.querySelector("[data-compra-botones]");
  const cajaRecetas = document.querySelector("[data-compra-recetas]");
  let datos = [];
  try {
    datos = (await (await fetch(new URL("compra.json", raiz))).json()).recetas;
  } catch {
    vacia.textContent = TX.noCarga;
    return;
  }
  const pintar = () => {
    const pedidos = leerLista()
      .map((x) => {
        const d = datos.find((r) => r.slug === x.slug && r.idioma === x.idioma);
        if (!d) return null;
        return { receta: { meta: { titulo: d.titulo, raciones: d.raciones }, ingredientes: d.ingredientes }, raciones: x.raciones, d };
      })
      .filter(Boolean);
    vacia.hidden = pedidos.length > 0;
    botones.hidden = pedidos.length === 0;
    cajaRecetas.replaceChildren();
    for (const p of pedidos) {
      const fila = document.createElement("p");
      fila.className = "compra-receta";
      const a = document.createElement("a");
      a.href = new URL(p.d.url, raiz).href;
      a.textContent = p.d.titulo;
      const info = document.createElement("span");
      info.textContent = TX.raciones(p.raciones);
      const quitar = document.createElement("button");
      quitar.type = "button";
      quitar.className = "enlace";
      quitar.textContent = TX.quitar;
      quitar.addEventListener("click", () => {
        guardarLista(leerLista().filter((x) => !(x.slug === p.d.slug && x.idioma === p.d.idioma)));
        pintar();
      });
      fila.append(a, info, quitar);
      cajaRecetas.append(fila);
    }
    const lineas = listaCompra(pedidos);
    const cuerpo = document.createElement("tbody");
    lineas.forEach((l, n) => {
      const tr = document.createElement("tr");
      const td0 = document.createElement("td");
      td0.className = "check";
      const casilla = document.createElement("input");
      casilla.type = "checkbox";
      casilla.setAttribute("aria-labelledby", `cc${n} cn${n}`);
      casilla.addEventListener("change", () => tr.classList.toggle("hecho", casilla.checked));
      td0.append(casilla);
      const td1 = document.createElement("td");
      td1.className = "cant";
      td1.id = `cc${n}`;
      td1.textContent = formatoCantidad(l, idioma);
      const td2 = document.createElement("td");
      td2.id = `cn${n}`;
      td2.textContent = l.nombre;
      const pie = document.createElement("small");
      pie.textContent = l.recetas.join(", ");
      td2.append(" ", pie);
      tr.append(td0, td1, td2);
      tr.addEventListener("click", (e) => {
        if (e.target === casilla) return;
        casilla.checked = !casilla.checked;
        tr.classList.toggle("hecho", casilla.checked);
      });
      cuerpo.append(tr);
    });
    tabla.replaceChildren(cuerpo);
    tabla.hidden = lineas.length === 0;
    tabla.dataset.texto = lineas.map((l) => `${formatoCantidad(l, idioma)} ${l.nombre}`).join("\n");
  };
  document.querySelector("[data-compra-vaciar]").addEventListener("click", () => {
    guardarLista([]);
    pintar();
  });
  const copiar = document.querySelector("[data-compra-copiar]");
  copiar.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(tabla.dataset.texto || "");
      copiar.querySelector("span").textContent = TX.copiada;
    } catch {
      copiar.querySelector("span").textContent = TX.noCopiar;
    }
  });
  pintar();
}

// ---------- Ventana «La he cocinado»: explica qué pasa antes de mandar a GitHub
// Sin JavaScript (o sin <dialog>), los botones son enlaces normales al formulario.
function iniciarDialogoCocinado(d) {
  if (typeof d.showModal !== "function") return;
  const elegir = d.querySelector("[data-elegir-receta]");
  const contar = d.querySelector("[data-contar]");
  const editar = d.querySelector("[data-editar-tu]");
  const cajaEditar = d.querySelector(".dialogo-github");
  const base = contar.getAttribute("href");
  let origen = null;
  const actualizar = () => {
    if (!elegir) return;
    const o = elegir.selectedOptions[0];
    const hay = !!(o && o.value);
    contar.href = hay ? o.value : base;
    if (editar && hay) editar.href = o.dataset.editar;
    if (cajaEditar) cajaEditar.hidden = !hay;
  };
  // Buscador: se escribe, salen hasta 6 recetas que coinciden y se elige una.
  const buscar = d.querySelector("[data-buscar-receta]");
  const lista = d.querySelector("[data-sugerencias]");
  const aviso = d.querySelector("[data-aviso-elegir]");
  const sinTildes = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const opciones = elegir ? [...elegir.options].filter((o) => o.value) : [];
  let activa = -1;
  const pintar = () => {
    if (!buscar) return;
    const q = sinTildes(buscar.value.trim());
    lista.innerHTML = "";
    activa = -1;
    if (!q) { lista.hidden = true; buscar.setAttribute("aria-expanded", "false"); return; }
    // Primero las que tienen una palabra que empieza por lo escrito («pa» → Paella antes que Arepas).
    const empieza = (o) => (` ${sinTildes(o.textContent)}`.includes(` ${q}`) ? 0 : 1);
    const hallados = opciones.filter((o) => sinTildes(o.textContent).includes(q)).sort((a, b) => empieza(a) - empieza(b)).slice(0, 6);
    if (!hallados.length) {
      const li = document.createElement("li");
      li.className = "nada";
      li.textContent = lista.dataset.nada || "";
      lista.append(li);
    }
    hallados.forEach((o, i) => {
      const li = document.createElement("li");
      li.id = `sug-${i}`;
      li.setAttribute("role", "option");
      li.textContent = o.textContent;
      li.addEventListener("mousedown", (e) => { e.preventDefault(); escoger(o); });
      lista.append(li);
    });
    lista.hidden = false;
    buscar.setAttribute("aria-expanded", "true");
  };
  const escoger = (o) => {
    elegir.value = o.value;
    buscar.value = o.textContent;
    lista.hidden = true;
    buscar.setAttribute("aria-expanded", "false");
    if (aviso) aviso.hidden = true;
    actualizar();
    contar.focus();
  };
  buscar?.addEventListener("input", () => { elegir.value = ""; actualizar(); pintar(); });
  buscar?.addEventListener("keydown", (e) => {
    const items = [...lista.querySelectorAll('[role="option"]')];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!items.length) return;
      e.preventDefault();
      activa = (activa + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items.forEach((li, i) => li.classList.toggle("activa", i === activa));
      buscar.setAttribute("aria-activedescendant", items[activa].id);
    } else if (e.key === "Enter" && items.length) {
      e.preventDefault();
      const elegido = items[Math.max(activa, 0)].textContent;
      const o = opciones.find((x) => x.textContent === elegido);
      if (o) escoger(o);
    }
  });
  contar.addEventListener("click", (e) => {
    if (elegir && !elegir.value) {
      e.preventDefault();
      if (aviso) aviso.hidden = false;
      (buscar ?? elegir).focus();
    }
  });
  for (const b of d.querySelectorAll("[data-cerrar]")) b.addEventListener("click", () => d.close());
  // Un toque fuera de la caja (en el fondo oscuro) también cierra.
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("close", () => {
    document.documentElement.classList.remove("con-dialogo");
    origen?.focus();
  });
  for (const a of document.querySelectorAll("a[data-cocinado]")) {
    a.addEventListener("click", (e) => {
      // Ctrl+clic o clic central: abrir el formulario en otra pestaña, como cualquier enlace.
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      origen = a;
      actualizar();
      document.documentElement.classList.add("con-dialogo");
      d.showModal();
      (buscar ?? elegir ?? contar).focus();
    });
  }
}

// Sin cobertura en la cocina: las páginas visitadas se guardan para verlas sin conexión.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register(new URL("sw.js", raiz)).catch(() => {});
}

pintarContador();
addEventListener("storage", (e) => e.key === CLAVE_COMPRA && pintarContador());
const temporizadores = iniciarTemporizadores();
const art = document.querySelector("article.receta");
if (art) {
  iniciarReceta(art);
  iniciarTachado(art);
  iniciarBotonesTemporizador(art, temporizadores);
  const mc = document.querySelector("[data-modo-cocina]");
  if (mc) iniciarModoCocina(art, mc);
  const comp = document.querySelector("[data-compartir]");
  if (comp) iniciarCompartir(comp);
  document.querySelector("[data-imprimir]")?.addEventListener("click", () => print());
}
const rejilla = document.querySelector("[data-rejilla]");
if (rejilla) iniciarIndice(rejilla);
const azar = document.querySelector("[data-azar]");
if (azar && rejilla)
  azar.addEventListener("click", () => {
    const visibles = [...rejilla.querySelectorAll(".tarjeta:not([hidden]) a")];
    if (visibles.length) location.href = visibles[Math.floor(Math.random() * visibles.length)].href;
  });
const compra = document.querySelector("[data-compra-lista]");
if (compra) iniciarCompra(compra);
const dialogo = document.querySelector("[data-dialogo-cocinado]");
if (dialogo) iniciarDialogoCocinado(dialogo);
