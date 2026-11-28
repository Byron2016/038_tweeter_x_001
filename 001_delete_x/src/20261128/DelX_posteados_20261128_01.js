/**
 * Estos script funcionarios, pero toca cada 7 post estar poniendo 
 * que vuelva a hacer el trabajo, por eso se crea el archivo DelX_posteados_20261128_02.js
 * no se pudo probar su funcionamiento, me refiero al DelX_posteados_20261128_02.js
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
 * Paso 1: Busca los botones "..." dentro de los posts con `data-href^="/YoSoloYoYmiPers/status"`
 * y les aplica el color indicado para identificarlos visualmente.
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
 * Paso 2: Localiza el menú desplegable abierto (`[role="menu"]`) y hace clic
 * en el ítem "Eliminar" (validando texto y/o ícono de papelera).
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
 * Paso 3: Valida que se desplegó la segunda pantalla (modal de confirmación "¿Quieres eliminar el post?")
 * y hace clic en el botón "Eliminar" de esa pantalla.
 * @returns {Promise<boolean>}
 */
async function confirmarEnSegundaPantalla() {
  // 3a. Validar que el modal de confirmación esté visible en pantalla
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

  // 3b. Buscar y hacer clic en el botón "Eliminar" dentro de la segunda pantalla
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
 * Orquestador principal: recorre cada botón "...", abre el menú,
 * pulsa "Eliminar" y confirma en la segunda pantalla.
 * @param {{ color?: string, delayEntrePostsMs?: number }} [config]
 */
async function procesarEliminacionDePosts({ color = 'yellow', delayEntrePostsMs = 1500 } = {}) {
  const botones = buscarYPintarBotonesPost(color);
  console.log(`Posts detectados: ${botones.length}`);

  for (let i = 0; i < botones.length; i++) {
    const boton = botones[i];

    // Si el post ya fue eliminado o desmontado del DOM, se omite
    if (!document.body.contains(boton)) continue;

    // 1. Llevar el botón al centro de la pantalla y abrir su menú
    boton.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await esperar(400);
    boton.click();

    // 2. Identificar y pulsar "Eliminar" en el menú desplegable (Gráfico 1)
    const clicEnMenuOk = await hacerClicEnEliminarDelMenu();
    if (!clicEnMenuOk) continue;

    // 3. Validar la segunda pantalla y pulsar "Eliminar" allí (Gráfico 2)
    const confirmadoOk = await confirmarEnSegundaPantalla();
    if (!confirmadoOk) continue;

    console.log(`Post ${i + 1} de ${botones.length} eliminado.`);
    await esperar(delayEntrePostsMs);
  }

  console.log('Proceso completado.');
}

// Ejemplo de ejecución:
procesarEliminacionDePosts({ color: 'yellow', delayEntrePostsMs: 1500 });