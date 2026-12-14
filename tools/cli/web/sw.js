// quecocino: guarda lo que visitas para poder cocinar sin conexión.
// Red primero; si la red tarda más de 3 s y hay copia guardada, se sirve la copia (la red sigue y la renueva).
// La versión la pone el generador de la web: cambia cuando cambian el CSS o el JS y borra las cachés viejas.
const VERSION = "__VERSION__";
const CACHE = `quecocino-${VERSION}`;
const MAXIMO = 150; // entradas; al pasarse se borran las más antiguas
const ESPERA_MS = 3000;
const BASICOS = [
  "./",
  "./index.html",
  "./en/index.html",
  "./compra.html",
  "./en/shopping.html",
  `./estilos.css?v=${VERSION}`,
  `./app.js?v=${VERSION}`,
  "./js/escala.js",
  "./js/compra.js",
  "./favicon.svg",
  "./compra.json",
];
const SIN_CONEXION = (en) => `<!doctype html><html lang="${en ? "en" : "es"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${en ? "Offline" : "Sin conexión"} | quecocino</title>
<body style="font:18px/1.5 system-ui,sans-serif;max-width:36em;margin:3em auto;padding:0 16px;background:#fbf7f0;color:#2a2420">
<h1>${en ? "Offline" : "Sin conexión"}</h1><p>${
  en
    ? "This recipe is not saved on this device yet. The ones you opened while online are."
    : "Esta receta todavía no está guardada en este dispositivo. Las que ya abriste con conexión sí lo están."
}</p>
<p><a href="${new URL(en ? "./en/index.html" : "./index.html", self.registration.scope).href}">${en ? "Back to the recipes" : "Volver a las recetas"}</a></p></body></html>`;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      // Si falta algún básico (p. ej. una web sin versión inglesa) no se pierde el resto.
      .then((c) => Promise.all(BASICOS.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("quecocino") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function recortar(cache) {
  const claves = await cache.keys();
  // Las claves salen en orden de inserción: las primeras son las más antiguas.
  for (let i = 0; i < claves.length - MAXIMO; i++) await cache.delete(claves[i]);
}

async function guardar(req, res) {
  const cache = await caches.open(CACHE);
  await cache.put(req, res);
  await recortar(cache);
}

function copiaGuardada(req) {
  // Las páginas se buscan sin la consulta (?categoria=arroz sirve la portada guardada).
  return caches.match(req, { ignoreSearch: req.mode === "navigate" });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const red = fetch(req).then((res) => {
    if (res.ok && res.type === "basic") e.waitUntil(guardar(req, res.clone()));
    return res;
  });
  e.waitUntil(red.catch(() => {}));
  e.respondWith(
    new Promise((resolver) => {
      let hecho = false;
      const responder = (r) => {
        if (!hecho && r) {
          hecho = true;
          resolver(r);
        }
      };
      const reloj = setTimeout(async () => responder(await copiaGuardada(req)), ESPERA_MS);
      red.then(
        (res) => {
          clearTimeout(reloj);
          responder(res);
        },
        async () => {
          clearTimeout(reloj);
          const copia = await copiaGuardada(req);
          if (copia) return responder(copia);
          // Solo las páginas reciben el aviso; un script o un JSON que falta falla como fallaría sin service worker.
          if (req.mode === "navigate")
            return responder(new Response(SIN_CONEXION(/\/en\//.test(new URL(req.url).pathname)), { headers: { "Content-Type": "text/html; charset=utf-8" } }));
          responder(Response.error());
        },
      );
    }),
  );
});

// Al tocar el aviso de un temporizador, se vuelve a la receta.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ventanas) => {
      for (const v of ventanas) if (v.url.split("#")[0] === url.split("#")[0] && "focus" in v) return v.focus();
      return self.clients.openWindow(url);
    }),
  );
});
