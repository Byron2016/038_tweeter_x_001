/**
 * Elimina Posts
 * DelX_Post_20261229_001.js
 * 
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
 * Registra en consola el avance paso a paso con hora.
 * @param {string} mensaje
 * @param {'info' | 'ok' | 'warn'} [nivel]
 */
function narrar(mensaje, nivel = 'info') {
  const hora = new Date().toLocaleTimeString('es-EC', { hour12: false });
  const prefijo = `[${hora}] [DelX]`;
  if (nivel === 'warn') {
    console.warn(`${prefijo} ⚠️ ${mensaje}`);
  } else if (nivel === 'ok') {
    console.log(`${prefijo} ✅ ${mensaje}`);
  } else {
    console.log(`${prefijo} ▶️ ${mensaje}`);
  }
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
  narrar('Buscando menú desplegable abierto para pulsar "Eliminar"...');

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
    narrar('No se encontró la opción "Eliminar" en el menú desplegable.', 'warn');
    return false;
  }

  itemEliminar.click();
  narrar('Clic realizado en "Eliminar" dentro del menú.');
  return true;
}

/**
 * Valida que se desplegó la segunda pantalla ("¿Eliminar el post?")
 * y hace clic en el botón "Eliminar" de confirmación.
 * @returns {Promise<boolean>}
 */
async function confirmarEnSegundaPantalla() {
  narrar('Esperando la segunda pantalla de confirmación...');

  const modalConfirmacion = await esperarElemento(() => {
    const dialogos = Array.from(
      document.querySelectorAll('[role="dialog"][data-slot="xds-modal-surface"], [role="dialog"]')
    );

    return dialogos.find((dialogo) => {
      if (!esVisible(dialogo)) return false;
      const texto = normalizarTexto(dialogo);
      const coincideTexto =
        texto.includes('eliminar el post') ||
        texto.includes('quieres eliminar el post') ||
        texto.includes('esta acción no se puede revertir');

      const tieneBotonEliminar = Array.from(dialogo.querySelectorAll('button')).some(
        (btn) => esVisible(btn) && normalizarTexto(btn) === 'eliminar'
      );

      return coincideTexto && tieneBotonEliminar;
    });
  });

  if (!modalConfirmacion) {
    narrar('No se validó la segunda pantalla de confirmación.', 'warn');
    return false;
  }

  narrar('Modal de confirmación validado. Buscando botón "Eliminar"...');

  const botonConfirmar = await esperarElemento(() => {
    const botones = Array.from(
      modalConfirmacion.querySelectorAll('button[data-slot="xds-button"], button')
    );

    return (
      botones.find((btn) => {
        if (!esVisible(btn)) return false;
        const texto = normalizarTexto(btn);
        return btn.className.includes('bg-btn-destructive') || texto === 'eliminar';
      }) || null
    );
  });

  if (!botonConfirmar) {
    narrar('No se encontró el botón "Eliminar" dentro de la segunda pantalla.', 'warn');
    return false;
  }

  botonConfirmar.click();
  narrar('Confirmación enviada al pulsar "Eliminar".');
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
  narrar(`Haciendo scroll hacia abajo y esperando ${esperaScrollMs} ms para cargar más posts...`);
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
  await esperar(esperaScrollMs);
  const encontrados = buscarYPintarBotonesPost(color);
  narrar(`Tras el scroll se detectaron ${encontrados.length} botones de post.`);
  return encontrados;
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
  loteCada = 15,
} = {}) {
  let totalEliminados = 0;
  let eliminadosEnLoteActual = 0;
  let intentosSinNuevos = 0;
  let detenidoPorUsuario = false;
  const botonesFallidos = new WeakSet();

  narrar(`Iniciando limpieza. Preguntaré cada ${loteCada} eliminaciones.`);

  while (!detenidoPorUsuario) {
    const botones = buscarYPintarBotonesPost(color).filter((btn) => !botonesFallidos.has(btn));
    narrar(`Ronda iniciada: ${botones.length} posts pendientes en vista.`);

    if (botones.length === 0) {
      intentosSinNuevos++;
      narrar(
        `No hay más botones visibles. Intentando cargar más (${intentosSinNuevos}/${maxIntentosSinNuevos})...`,
        'warn'
      );

      if (intentosSinNuevos > maxIntentosSinNuevos) {
        narrar('Se alcanzó el máximo de reintentos sin posts nuevos.');
        break;
      }

      await cargarMasBotonesConScroll(color, esperaScrollMs);
      continue;
    }

    intentosSinNuevos = 0;
    let eliminoAlMenosUnoEnEstaRonda = false;

    for (const boton of botones) {
      if (!document.body.contains(boton) || botonesFallidos.has(boton)) continue;

      narrar(`Revisando post ${eliminadosEnLoteActual + 1} del lote actual...`);
      boton.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await esperar(400);
      narrar('Abriendo menú "..." del post.');
      boton.click();

      const clicEnMenuOk = await hacerClicEnEliminarDelMenu();
      if (!clicEnMenuOk) {
        narrar('No pude pulsar "Eliminar" en el menú; salto este post.', 'warn');
        botonesFallidos.add(boton);
        continue;
      }

      const confirmadoOk = await confirmarEnSegundaPantalla();
      if (!confirmadoOk) {
        narrar('No se confirmó en el modal; salto este post.', 'warn');
        botonesFallidos.add(boton);
        continue;
      }

      totalEliminados++;
      eliminadosEnLoteActual++;
      eliminoAlMenosUnoEnEstaRonda = true;
      narrar(
        `Post eliminado. Lote: ${eliminadosEnLoteActual}/${loteCada} | Total acumulado: ${totalEliminados}.`,
        'ok'
      );

      narrar(`Esperando ${delayEntrePostsMs} ms antes del siguiente post...`);
      await esperar(delayEntrePostsMs);

      if (loteCada > 0 && eliminadosEnLoteActual >= loteCada) {
        eliminadosEnLoteActual = 0;
        narrar(`Lote de ${loteCada} completado. Solicitando confirmación para continuar...`);
        const continua = preguntarSiContinua(totalEliminados, loteCada);
        if (!continua) {
          detenidoPorUsuario = true;
          narrar('Proceso detenido por el usuario.', 'warn');
          break;
        }
        narrar('El usuario decidió continuar.');
      }
    }

    if (detenidoPorUsuario) break;

    await cargarMasBotonesConScroll(color, esperaScrollMs);

    const quedanBotones = buscarYPintarBotonesPost(color).some((b) => !botonesFallidos.has(b));
    if (!eliminoAlMenosUnoEnEstaRonda && !quedanBotones) {
      intentosSinNuevos++;
      narrar(
        `Sin eliminaciones en esta ronda ni botones restantes (${intentosSinNuevos}/${maxIntentosSinNuevos}).`,
        'warn'
      );
      if (intentosSinNuevos > maxIntentosSinNuevos) {
        break;
      }
    }
  }

  narrar(`Proceso finalizado. Total de posts eliminados: ${totalEliminados}.`, 'ok');
}

eliminarTodosLosPosts({
  color: 'yellow',
  delayEntrePostsMs: 1500,
  maxIntentosSinNuevos: 4,
  esperaScrollMs: 1800,
  loteCada: 40,
});
