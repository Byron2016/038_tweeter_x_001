/**
 * Estos script funcionarios, elimina los repost 
 * Hay que estar en la pestaña Reposts de X
 * Crea y devuelve new Promise(...): Permite usar await esperar(1000) dentro de una función async o encadenar .then(...) sin bloquear el hilo principal de JavaScript.
 */

/**
 * Pausa la ejecución durante `ms` milisegundos.
 * @param {number} ms
 * @returns {Promise<void>}
 */
function esperar(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Normaliza el texto visible de un elemento para comparaciones seguras.
 * @param {Element | null} el
 * @returns {string}
 */
function normalizarTexto(el) {
  return (el?.innerText || el?.textContent || '').trim().toLowerCase();
}

/**
 * Verifica si un elemento existe y está visible en pantalla.
 * @param {Element | null} el
 * @returns {boolean}
 */
function esVisible(el) {
  if (!el) return false;
  const rect = el.getBoundingClientRect();
  const estilo = getComputedStyle(el);
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    estilo.visibility !== 'hidden' &&
    estilo.display !== 'none'
  );
}

/**
 * Espera por polling hasta que `buscarFn` devuelva un elemento válido o venza `timeoutMs`.
 * El polling (o sondeo periódico) es una técnica en la que un programa repite una comprobación a intervalos regulares hasta que se cumple una condición, aparece un resultado o se agota el tiempo límite.
 * En una interfaz web o automatización del navegador, los elementos del DOM a veces no existen todavía cuando corre el código (por ejemplo, llegan tras una petición de red, una animación o un renderizado asíncrono). En lugar de "adivinar" con un tiempo fijo y cruzar los dedos, el polling pregunta cada cierto tiempo (intervaloMs): "¿Ya está listo?".
 * @template T
 * @param {() => T | null} buscarFn
 * @param {{ timeoutMs?: number, intervaloMs?: number }} [opciones]
 * @returns {Promise<T | null>}
 */
async function esperarElemento(buscarFn, { timeoutMs = 4000, intervaloMs = 100 } = {}) {
  const inicio = Date.now();
  while (Date.now() - inicio < timeoutMs) {
    const encontrado = buscarFn();
    if (encontrado) return encontrado;
    await esperar(intervaloMs);
  }
  return null;
}

/**
 * Busca los botones de retweet dentro de `div#urt:reposts:yosoloyoymipers`
 * y les aplica el color indicado.
 * @param {string} color
 * @param {string} textColor
 * @returns {HTMLButtonElement[]}
 */
function buscarYPintarBotonesRetweet(color = 'yellow', textColor = 'black') {
  const contenedor = document.getElementById('urt:reposts:yosoloyoymipers');
  if (!contenedor) {
    console.warn('No se encontró el contenedor #urt:reposts:yosoloyoymipers.');
    return [];
  }

  const selector = 'ul > li div[data-engagement-action="retweet"] button';
  const botones = Array.from(contenedor.querySelectorAll(selector));

  for (const boton of botones) {
    boton.style.setProperty('background-color', color, 'important');
    boton.style.setProperty('color', textColor, 'important');
  }

  return botones;
}

/**
 * Espera a que se despliegue el menú de opciones del repost y hace clic
 * en el ítem "Deshacer repost".
 * @returns {Promise<boolean>}
 */
async function hacerClicEnDeshacerRepost() {
  const itemDeshacer = await esperarElemento(() => {
    const menuActivo = Array.from(
      document.querySelectorAll('[role="menu"][data-slot="xds-menu-content"]')
    ).find(esVisible);

    if (!menuActivo) return null;

    const items = Array.from(menuActivo.querySelectorAll('[role="menuitem"]'));
    return items.find((item) => {
      if (!esVisible(item)) return false;
      return normalizarTexto(item).includes('deshacer repost');
    });
  });

  if (!itemDeshacer) {
    console.warn('No se encontró la opción "Deshacer repost" en el menú.');
    return false;
  }

  itemDeshacer.click();
  return true;
}

/**
 * Hace scroll hacia abajo para cargar más reposts y vuelve a pintar los botones encontrados.
 * @param {string} color
 * @param {number} esperaScrollMs
 * @returns {Promise<HTMLButtonElement[]>}
 */
async function cargarMasRepostsConScroll(color, esperaScrollMs = 1800) {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  await esperar(esperaScrollMs);
  return buscarYPintarBotonesRetweet(color);
}

/**
 * Pregunta al usuario cada `loteCada` acciones si desea continuar o detener el proceso.
 * @param {number} totalDeshechos
 * @param {number} maxEliminaciones
 * @param {number} loteCada
 * @returns {boolean}
 */
function preguntarSiContinuaRepost(totalDeshechos, maxEliminaciones, loteCada) {
  return window.confirm(
    `Se han deshecho ${totalDeshechos} de ${maxEliminaciones} reposts (cada ${loteCada}).\n\n¿Deseas continuar?`
  );
}

/**
 * Orquestador continuo con tope máximo y consulta periódica cada `loteCada` acciones.
 * @param {{
 *   color?: string,
 *   delayEntreAccionesMs?: number,
 *   maxEliminaciones?: number,
 *   loteCada?: number,
 *   maxIntentosSinNuevos?: number,
 *   esperaScrollMs?: number
 * }} [config]
 */
async function deshacerRepostsConLimite({
  color = 'yellow',
  delayEntreAccionesMs = 1200,
  maxEliminaciones = 5,
  loteCada = 2,
  maxIntentosSinNuevos = 4,
  esperaScrollMs = 1800,
} = {}) {
  let totalDeshechos = 0;
  let hechosEnLote = 0;
  let intentosSinNuevos = 0;
  let detenidoPorUsuario = false;
  const botonesFallidos = new WeakSet();

  while (!detenidoPorUsuario && totalDeshechos < maxEliminaciones) {
    const botones = buscarYPintarBotonesRetweet(color).filter((btn) => !botonesFallidos.has(btn));

    if (botones.length === 0) {
      intentosSinNuevos++;
      console.log(
        `Sin botones visibles. Intentando cargar más (${intentosSinNuevos}/${maxIntentosSinNuevos})...`
      );

      if (intentosSinNuevos > maxIntentosSinNuevos) {
        break;
      }

      await cargarMasRepostsConScroll(color, esperaScrollMs);
      continue;
    }

    intentosSinNuevos = 0;
    let hizoAlMenosUno = false;

    for (const boton of botones) {
      if (detenidoPorUsuario || totalDeshechos >= maxEliminaciones) break;
      if (!document.body.contains(boton) || botonesFallidos.has(boton)) continue;

      boton.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await esperar(400);
      boton.click();

      const ok = await hacerClicEnDeshacerRepost();
      if (!ok) {
        botonesFallidos.add(boton);
        continue;
      }

      totalDeshechos++;
      hechosEnLote++;
      hizoAlMenosUno = true;
      console.log(`Repost deshecho (${totalDeshechos}/${maxEliminaciones}).`);

      // Pregunta cada `loteCada` elementos, siempre que aún no se haya alcanzado el tope final
      if (loteCada > 0 && hechosEnLote >= loteCada && totalDeshechos < maxEliminaciones) {
        hechosEnLote = 0;
        if (!preguntarSiContinuaRepost(totalDeshechos, maxEliminaciones, loteCada)) {
          detenidoPorUsuario = true;
          console.log('Proceso detenido por el usuario.');
          break;
        }
      }

      if (!detenidoPorUsuario && totalDeshechos < maxEliminaciones) {
        await esperar(delayEntreAccionesMs);
      }
    }

    if (detenidoPorUsuario || totalDeshechos >= maxEliminaciones) break;

    await cargarMasRepostsConScroll(color, esperaScrollMs);

    const quedanBotones = buscarYPintarBotonesRetweet(color).some((b) => !botonesFallidos.has(b));
    if (!hizoAlMenosUno && !quedanBotones) {
      intentosSinNuevos++;
      if (intentosSinNuevos > maxIntentosSinNuevos) {
        break;
      }
    }
  }

  console.log(`Proceso finalizado. Total deshechos: ${totalDeshechos}/${maxEliminaciones}.`);
}

// Ejemplo: máximo 5 reposts, preguntando cada 2
deshacerRepostsConLimite({
  color: 'yellow',
  delayEntreAccionesMs: 1200,
  maxEliminaciones: 100,
  loteCada: 50,
  maxIntentosSinNuevos: 4,
  esperaScrollMs: 1800,
});