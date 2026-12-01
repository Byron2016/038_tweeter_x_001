/**
 * Estos script funcionarios, pero ya no toca cada 7 post estar poniendo 
 * que vuelva a hacer el trabajo, como era en el archivo DelX_posteados_20261128_01.js
 * no se pudo probar su funcionamiento, me refiero al DelX_posteados_20261128_03.js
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
 * Normaliza el texto visible de un elemento (sin espacios extra ni mayúsculas).
 * @param {Element | null} el
 * @returns {string}
 */
function normalizarTexto(el) {
  return (el?.innerText || el?.textContent || '').trim().toLowerCase();
}

/**
 * Verifica si un elemento existe y es visible en pantalla.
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
 * Espera por polling hasta que `buscarFn` devuelva un elemento válido o expire el tiempo.
 * @template T
 * @param {() => T | null} buscarFn
 * @param {{ timeoutMs?: number, intervaloMs?: number }} [opciones]
 * @returns {Promise<T | null>}
 */
async function esperarElemento(buscarFn, { timeoutMs = 4000, intervaloMs = 100 } = {}) {
  const inicio = Date.now();
  while (Date.now() - inicio < timeoutMs) {
    const resultado = buscarFn();
    if (resultado) return resultado;
    await esperar(intervaloMs);
  }
  return null;
}

/**
 * Busca los botones "..." dentro de los posts con `data-href^="/YoSoloYoYmiPers/status"`
 * y les aplica el color indicado.
 * @param {string} color
 * @param {string} textColor
 * @returns {HTMLButtonElement[]}
 */
function buscarYPintarBotonesPost(color = 'yellow', textColor = 'black') {
  const selector =
    'div[data-href^="/YoSoloYoYmiPers/status"] button[data-slot="xds-menu-trigger"]:has(use[href="#icon-more-dots-hor"])';

  const botones = Array.from(document.querySelectorAll(selector));

  for (const boton of botones) {
    boton.style.setProperty('background-color', color, 'important');
    boton.style.setProperty('color', textColor, 'important');
  }

  return botones;
}

/**
 * Localiza el menú desplegable abierto (`[role="menu"]`) y hace clic
 * en el ítem "Eliminar".
 * @returns {Promise<boolean>}
 */
async function hacerClicEnEliminarDelMenu() {
  const itemEliminar = await esperarElemento(() => {
    const menuActivo = Array.from(
      document.querySelectorAll('[role="menu"][data-slot="xds-menu-content"]')
    ).find(esVisible);

    if (!menuActivo) return null;

    const items = Array.from(menuActivo.querySelectorAll('[role="menuitem"]'));
    return items.find((item) => {
      if (!esVisible(item)) return false;
      const tienePapelera = Boolean(item.querySelector('[data-icon="icon-trashcan"]'));
      const diceEliminar = normalizarTexto(item).includes('eliminar');
      return tienePapelera || diceEliminar;
    });
  });

  if (!itemEliminar) {
    console.warn('No se encontró la opción "Eliminar" en el menú desplegable.');
    return false;
  }

  itemEliminar.click();
  return true;
}

/**
 * Valida que se desplegó la segunda pantalla ("¿Quieres eliminar el post?")
 * y hace clic en el botón "Eliminar" de confirmación.
 * @returns {Promise<boolean>}
 */
async function confirmarEnSegundaPantalla() {
  const modalConfirmacion = await esperarElemento(() => {
    const dialogos = Array.from(
      document.querySelectorAll('[role="dialog"][data-slot="xds-modal-surface"]')
    );

    return dialogos.find((dialogo) => {
      if (!esVisible(dialogo)) return false;
      return normalizarTexto(dialogo).includes('quieres eliminar el post');
    });
  });

  if (!modalConfirmacion) {
    console.warn('No se validó la segunda pantalla de confirmación.');
    return false;
  }

  const botonConfirmar = await esperarElemento(() => {
    const botones = Array.from(
      modalConfirmacion.querySelectorAll('button[data-slot="xds-button"], button')
    );

    return botones.find((btn) => {
      if (!esVisible(btn)) return false;
      const esDestructivo = btn.className.includes('bg-btn-destructive');
      const esTextoEliminar = normalizarTexto(btn) === 'eliminar';
      return esDestructivo || esTextoEliminar;
    });
  });

  if (!botonConfirmar) {
    console.warn('No se encontró el botón "Eliminar" dentro de la segunda pantalla.');
    return false;
  }

  botonConfirmar.click();
  return true;
}

/**
 * Hace scroll hacia abajo para forzar la carga de más posts en feeds dinámicos
 * y busca nuevamente los botones objetivo.
 * @param {string} color
 * @param {number} esperaScrollMs
 * @returns {Promise<HTMLButtonElement[]>}
 */
async function cargarMasBotonesConScroll(color, esperaScrollMs = 1800) {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  await esperar(esperaScrollMs);
  return buscarYPintarBotonesPost(color);
}

/**
 * Pregunta al usuario si desea continuar tras haber eliminado un lote de posts.
 * @param {number} totalEliminados
 * @param {number} loteCada
 * @returns {boolean}
 */
function preguntarSiContinua(totalEliminados, loteCada) {
  return window.confirm(
    `Se han eliminado ${totalEliminados} posts (lotes de ${loteCada}).\n\n¿Deseas continuar eliminando los siguientes?`
  );
}

/**
 * Orquestador continuo con pausa/consulta cada `loteCada` eliminaciones.
 * @param {{
 *   color?: string,
 *   delayEntrePostsMs?: number,
 *   maxIntentosSinNuevos?: number,
 *   esperaScrollMs?: number,
 *   loteCada?: number
 * }} [config]
 */
async function eliminarTodosLosPosts({
  color = 'yellow',
  delayEntrePostsMs = 1500,
  maxIntentosSinNuevos = 4,
  esperaScrollMs = 1800,
  loteCada = 10,
} = {}) {
  let totalEliminados = 0;
  let eliminadosEnLoteActual = 0;
  let intentosSinNuevos = 0;
  let detenidoPorUsuario = false;
  const botonesFallidos = new WeakSet();

  while (!detenidoPorUsuario) {
    const botones = buscarYPintarBotonesPost(color).filter((btn) => !botonesFallidos.has(btn));

    if (botones.length === 0) {
      intentosSinNuevos++;
      console.log(
        `No hay más botones visibles. Intentando cargar más (${intentosSinNuevos}/${maxIntentosSinNuevos})...`
      );

      if (intentosSinNuevos > maxIntentosSinNuevos) {
        break;
      }

      await cargarMasBotonesConScroll(color, esperaScrollMs);
      continue;
    }

    intentosSinNuevos = 0;
    let eliminoAlMenosUnoEnEstaRonda = false;

    for (const boton of botones) {
      if (!document.body.contains(boton) || botonesFallidos.has(boton)) continue;

      boton.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await esperar(400);
      boton.click();

      const clicEnMenuOk = await hacerClicEnEliminarDelMenu();
      if (!clicEnMenuOk) {
        botonesFallidos.add(boton);
        continue;
      }

      const confirmadoOk = await confirmarEnSegundaPantalla();
      if (!confirmadoOk) {
        botonesFallidos.add(boton);
        continue;
      }

      totalEliminados++;
      eliminadosEnLoteActual++;
      eliminoAlMenosUnoEnEstaRonda = true;
      console.log(`Eliminado correctamente (total acumulado: ${totalEliminados}).`);
      await esperar(delayEntrePostsMs);

      // Cada `loteCada` eliminaciones exitosas, pregunta si sigue o para
      if (loteCada > 0 && eliminadosEnLoteActual >= loteCada) {
        eliminadosEnLoteActual = 0;
        const continua = preguntarSiContinua(totalEliminados, loteCada);
        if (!continua) {
          detenidoPorUsuario = true;
          console.log('Proceso detenido por el usuario.');
          break;
        }
      }
    }

    if (detenidoPorUsuario) break;

    await cargarMasBotonesConScroll(color, esperaScrollMs);

    const quedanBotones = buscarYPintarBotonesPost(color).some((b) => !botonesFallidos.has(b));
    if (!eliminoAlMenosUnoEnEstaRonda && !quedanBotones) {
      intentosSinNuevos++;
      if (intentosSinNuevos > maxIntentosSinNuevos) {
        break;
      }
    }
  }

  console.log(`Proceso finalizado. Total de posts eliminados: ${totalEliminados}.`);
}

// Ejemplo: pregunta cada 5 eliminaciones si deseas seguir o parar
eliminarTodosLosPosts({
  color: 'yellow',
  delayEntrePostsMs: 1500,
  maxIntentosSinNuevos: 4,
  esperaScrollMs: 1800,
  loteCada: 7,
});