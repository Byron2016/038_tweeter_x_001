/**
 * @fileoverview Script de automatización reactiva para la limpieza de perfil en X (Twitter).
 * Utiliza MutationObserver para interactuar dinámicamente con el DOM y optimizar el espacio en pantalla.
 */

/**
 * CONFIGURACIÓN GENERAL DEL SCRIPT
 * Centraliza selectores, textos de idioma, configuraciones de scroll y tiempos de espera.
 * @type {Object}
 */
const PARAMETROS = {
  language: 'es', // Idioma de la interfaz de X ("es" para español, "en" para inglés)
  userName: '@YoSoloYoYmiPers', // Handle exacto del usuario a procesar
  ancestor: 6,
  colors: {
    col_post_01: 'yellow', // Color de marcado para posts normales detectados
    col_post_02: 'red' // Color de marcado para el flujo de re-retweet
  },
  selectores: {
    caret: 'button[data-testid="caret"]',
    dropdown: 'div[data-testid="Dropdown"]',
    confirmDelete: 'button[data-testid="confirmationSheetConfirm"]',
    cellInner: 'div[data-testid="cellInnerDiv"]',
    unretweetConfirm: 'div[data-testid="unretweetConfirm"]',
    retweetConfirm: 'div[data-testid="retweetConfirm"]',
    retweetBtn: 'button[data-testid="retweet"]',
    unretweetBtn: 'button[data-testid="unretweet"]'
  },
  textToSearch: {
    es: 'Eliminar',
    en: 'Delete'
  },
  eliminPost: {
    scrollNumber: 2 // Número de lotes procesados antes de pedir confirmación al usuario
  },
  delays: {
    clickAccion: 800,
    esperaConfirmar: 1200,
    esperaProcesamiento: 1500,
    esperaScroll: 2500
  }
};

// ==========================================
// --- FUNCIONES DE UTILIDAD Y NAVEGACIÓN ---
// ==========================================

/**
 * Genera una pausa asíncrona controlada utilizando promesas y temporizadores nativos.
 * @param {number} ms - Tiempo de espera en milisegundos.
 * @returns {Promise<void>} Promesa que se resuelve al cumplirse el tiempo establecido.
 */
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Sube de forma recursiva a través del árbol de nodos del DOM hasta alcanzar un ancestro específico.
 * @param {Object} params - Objeto de parámetros de la función.
 * @param {HTMLElement} params.node - El nodo HTML de partida.
 * @param {number} [params.parentNumber=1] - Cantidad de niveles verticales a ascender en el DOM.
 * @returns {HTMLElement} El nodo ancestro hallado o el último nodo alcanzable en la raíz.
 */
function findParent({ node, parentNumber = 1 } = {}) {
  let i = 1;
  let parentNode = node.parentNode;
  if (!parentNode) return node;
  while (i < parentNumber) {
    i++;
    parentNode = findParent({ node: parentNode });
  }
  return parentNode;
}

/**
 * Analiza de forma segura el contenedor de un menú desplegable para extraer cualquier texto legible.
 * Previene fallas críticas si la plataforma altera las clases o la anidación interna de los textos.
 * @param {HTMLElement} nodoDropdown - El contenedor del menú desplegable de opciones.
 * @returns {string} El texto limpio extraído del menú (en minúsculas o vacío si no hay coincidencia).
 */
function obtenerTextoMenu(nodoDropdown) {
  const menuItems = nodoDropdown.querySelectorAll('[role="menuitem"], div');
  for (const item of menuItems) {
    const texto = item.textContent?.trim();
    if (texto) return texto;
  }
  return '';
}

// ==========================================
// --- MÓDULO DE ELIMINACIÓN DE FOTOS -------
// ==========================================

/**
 * Localiza el elemento de enlace de una imagen específica dentro de la cuadrícula de fotos del perfil.
 * @param {Object} params - Objeto de parámetros.
 * @param {number} [params.photoSecuential=0] - Índice secuencial del elemento en el grid.
 * @param {number} [params.photoGridPos=0] - Posición estructural dentro del contenedor del grid.
 * @returns {HTMLAnchorElement|null} El nodo del enlace de la foto encontrada o null si no existe.
 */
function nextPhoto({ photoSecuential = 0, photoGridPos = 0 } = {}) {
  const elemToFind = `verticalGridItem-${photoSecuential}-profile-grid-${photoGridPos}`;
  const container = document.getElementById(elemToFind);
  if (!container) return null;
  const elemFinded = container.getElementsByTagName('a');
  return elemFinded.length ? elemFinded[0] : null;
}

/**
 * Busca y resalta el botón de opciones (caret) del usuario en la sección de fotos basándose en el nombre de perfil.
 * @param {Object} params - Objeto de parámetros.
 * @param {string} [params.userName="@userName"] - Handle del usuario a buscar.
 * @param {string} [params.color="yellow"] - Color de fondo para depuración visual.
 * @param {number} [params.ancestor=2] - Niveles a subir para hallar el contenedor común antes del caret.
 * @returns {HTMLElement|null} El nodo del botón caret o null si no se localiza.
 */
function findUserCaret({ userName = '@userName', color = 'yellow', ancestor = 2 } = {}) {
  let userCaret = null;
  for (const d of document.querySelectorAll('div[data-testid="User-Name"]')) {
    const text = d.textContent;
    if (text && text.includes(userName)) {
      const te = findParent({ node: d, parentNumber: ancestor });
      const ta = te.nextElementSibling;
      if (ta) {
        ta.style.backgroundColor = color;
        userCaret = ta;
      }
    }
  }
  return userCaret;
}

/**
 * Flujo secundario para la eliminación en la vista de fotos. Abre el caret y confirma el borrado.
 * @param {Object} params - Objeto de parámetros.
 * @param {HTMLElement} params.userCaret - Nodo que contiene el botón de opciones (caret).
 * @param {string} [params.language="es"] - Idioma de la interfaz actual de X.
 * @returns {Promise<void|null>} Retorna null si el nodo es inválido, de lo contrario ejecuta el proceso asíncrono.
 */
async function findCaretDos({ userCaret, language = 'es' } = {}) {
  if (!userCaret) return null;
  const textToSearch = PARAMETROS.textToSearch[language] || PARAMETROS.textToSearch.es;
  for (const d of userCaret.querySelectorAll(PARAMETROS.selectores.caret)) {
    d.click();
    await wait(PARAMETROS.delays.esperaConfirmar);
    for (const c of document.querySelectorAll(PARAMETROS.selectores.dropdown)) {
      const existingText = obtenerTextoMenu(c);
      if (existingText.toLowerCase() === textToSearch.toLowerCase()) {
        const clickTarget = c.querySelector('[role="menuitem"]') || c.firstChild;
        if (clickTarget) clickTarget.click();
        await wait(PARAMETROS.delays.esperaConfirmar);
        for (const e of document.querySelectorAll(PARAMETROS.selectores.confirmDelete)) {
          e.click();
        }
      }
    }
  }
}

/**
 * Bucle controlador encargado de recorrer la galería de fotos secuencialmente para borrarlas.
 * @param {Object} params - Objeto de parámetros.
 * @param {number} [params.i=60] - Índice inicial de la foto.
 * @param {number} [params.j=0] - Posición del grid.
 * @param {string} [params.language="es"] - Idioma configurado.
 * @param {string} [params.userName="@userName"] - Handle del usuario dueño de las fotos.
 * @returns {Promise<void>}
 */
async function removePhotos({ i = 60, j = 0, language = 'es', userName = '@userName' } = {}) {
  const total = i;
  let next = nextPhoto({ photoSecuential: i, photoGridPos: j });
  while (next) {
    next.click();
    next.style.backgroundColor = 'yellow';
    await wait(PARAMETROS.delays.esperaConfirmar);
    console.log(`Eliminando foto ${i} de ${total}`);
    const userCaret = findUserCaret({ userName });
    await findCaretDos({ userCaret, language });
    await wait(PARAMETROS.delays.esperaConfirmar);
    i--;
    next = nextPhoto({ photoSecuential: i, photoGridPos: j });
    if (i === 50) next = null;
  }
}

// ==========================================================
// --- MÓDULO REACTIVO DE PROCESAMIENTO DE POSTS ------------
// ==========================================================

/**
 * @global
 * @type {MutationObserver|null} Instancia global del observador para controlar la reactividad del DOM.
 */
let selectorObserver = null;

/**
 * @global
 * @type {number} Contador de lotes de scroll procesados con éxito.
 */
let batchCounter = 0;

/**
 * @global
 * @type {number|null} Identificador del temporizador Watchdog de resguardo asíncrono.
 */
let watchdogTimer = null;

/**
 * Evalúa individualmente un nodo de tipo tweet (`cellInnerDiv`). Determina de manera reactiva
 * si corresponde a un contenido propio para borrarlo o a un retweet para deshacerlo.
 * * @param {HTMLElement} cellNode - Nodo nativo del DOM correspondiente a la celda del tweet.
 * @param {Object} params - Parámetros operativos heredados del orquestador.
 * @param {string} params.userName - Handle del usuario objetivo.
 * @param {string} params.language - Idioma del sistema.
 * @param {string} params.colors - Color hexadecimal o de sistema para marcar los botones procesados.
 * @param {boolean} params.modoRetweet - Flag para activar el procesamiento de retweets.
 * @param {boolean} params.modoForceRetweet - Flag para forzar la corrección de retweets rotos.
 * @returns {Promise<void>}
 */
async function procesarNodoPost(cellNode, params) {
  // Optimización de rendimiento reactivo: ignora elementos ya descartados del viewport visual
  if (cellNode.style.display === 'none') return;

  const text = cellNode.textContent;
  if (!text) return;

  // Caso 1: Es un Post o una Respuesta realizada por tu usuario
  if (text.includes(params.userName)) {
    console.log('Post/Respuesta propia detectada reactivamente: ', text.substring(0, 60) + '...');
    const elementsCaret = cellNode.querySelectorAll(PARAMETROS.selectores.caret);
    if (elementsCaret.length) {
      elementsCaret[0].style.backgroundColor = params.colors;
      await ejecuteDelete({ userCaret: elementsCaret[0], language: params.language });
      await wait(PARAMETROS.delays.clickAccion);

      /**
       * PATRÓN DE LIMPIEZA VERTICAL (previousElementSibling)
       * Uso de la API de nodos del navegador. Si este elemento es una respuesta propia (verde),
       * inspeccionamos el nodo hermano inmediatamente anterior en el DOM para comprobar si es
       * la publicación original a la que se respondió (rojo) y ocultarla del flujo para liberar espacio.
       */
      const nodoAnterior = cellNode.previousElementSibling;
      if (nodoAnterior && nodoAnterior.matches(PARAMETROS.selectores.cellInner)) {
        console.log(
          '[Interfaz] Ocultando el post original al que se respondió para liberar espacio.'
        );
        nodoAnterior.style.display = 'none';
      }

      // Oculta el contenedor de la respuesta propia recién eliminada
      console.log('[Interfaz] Ocultando respuesta borrada.');
      cellNode.style.display = 'none';
    }
  }
  // Caso 2: Es una publicación compartida (Retweet)
  else if (params.modoRetweet && text.includes('Reposteaste')) {
    console.log('Retweet detectado reactivamente.');
    const elementsButtonUnRetweet = cellNode.querySelectorAll(PARAMETROS.selectores.unretweetBtn);
    if (elementsButtonUnRetweet.length) {
      elementsButtonUnRetweet[0].style.backgroundColor = params.colors;
      const exito = await ejecutaDeleteRetweets({
        unRetweet: elementsButtonUnRetweet[0],
        language: params.language,
        color: params.colors
      });
      await wait(PARAMETROS.delays.clickAccion);

      // Si la API de X confirmó la remoción, ocultamos la celda para colapsar la pantalla hacia arriba
      if (exito) {
        console.log('[Interfaz] Ocultando retweet eliminado.');
        cellNode.style.display = 'none';
      }
    }
  }
  // Caso 4: Forzar Re-Retweet (Corrección de estados inconsistentes en la plataforma)
  else if (params.modoForceRetweet && text.includes('Reposteaste')) {
    console.log('Forzando re-retweet reactivamente...');
    const elementsButtonDoRetweet = cellNode.querySelectorAll(PARAMETROS.selectores.retweetBtn);
    if (elementsButtonDoRetweet.length) {
      elementsButtonDoRetweet[0].style.backgroundColor = params.colors;
      await ejecutaDoRetweets({
        doRetweet: elementsButtonDoRetweet[0],
        language: params.language,
        color: params.colors
      });
      await wait(PARAMETROS.delays.clickAccion);
    }
  }
}

/**
 * Interactúa con los modales flotantes de confirmación de X para deshacer un retweet de forma segura.
 * @param {Object} params - Parámetros de ejecución.
 * @param {HTMLElement} params.unRetweet - El nodo del botón nativo de retweet en verde.
 * @param {string} params.color - Color de depuración.
 * @returns {Promise<boolean>} Retorna true si la confirmación se completó con éxito, false ante cualquier error.
 */
async function ejecutaDeleteRetweets(params) {
  let canContinue = false;
  try {
    console.log(`Eliminando retweet`, params.unRetweet);
    params.unRetweet.click();
    await wait(PARAMETROS.delays.esperaProcesamiento);
    const elementsUnRetweetConfirm = document.querySelectorAll(
      PARAMETROS.selectores.unretweetConfirm
    );
    if (!elementsUnRetweetConfirm.length) return false;
    for (const c of elementsUnRetweetConfirm) {
      c.style.backgroundColor = params.color;
      c.click();
      await wait(PARAMETROS.delays.esperaProcesamiento);
    }
    canContinue = true;
  } catch (error) {
    console.error('Error en ejecutaDeleteRetweets:', error);
  }
  return canContinue;
}

/**
 * Despliega el submenú de un post propio, valida las cadenas de idioma ("Eliminar" o "Delete")
 * y confirma de forma asíncrona la destrucción definitiva de la publicación.
 * @param {Object} params - Parámetros de ejecución.
 * @param {HTMLElement} params.userCaret - Nodo del botón de menú caret del tweet.
 * @param {string} params.language - Idioma configurado en el script.
 * @returns {Promise<void|number>} Retorna 0 de manera anticipada si no se despliega el menú flotante.
 */
async function ejecuteDelete(params) {
  const idioma = params.language || PARAMETROS.language;
  const textToSearch = PARAMETROS.textToSearch[idioma] || PARAMETROS.textToSearch.es;
  params.userCaret.click();
  await wait(PARAMETROS.delays.clickAccion);
  const elementsToSearch = document.querySelectorAll(PARAMETROS.selectores.dropdown);
  if (!elementsToSearch.length) return 0;
  for (const c of elementsToSearch) {
    const existingText = obtenerTextoMenu(c);
    if (existingText.toLowerCase() === textToSearch.toLowerCase()) {
      const clickTarget = c.querySelector('[role="menuitem"]') || c.firstChild;
      if (clickTarget) clickTarget.click();
      await wait(PARAMETROS.delays.clickAccion);
      const confirmButtons = document.querySelectorAll(PARAMETROS.selectores.confirmDelete);
      for (const btn of confirmButtons) {
        btn.click();
      }
    }
  }
  await wait(PARAMETROS.delays.esperaConfirmar);
}

/**
 * Realiza un re-retweet artificial sobre publicaciones cuyo estado de sincronización con el servidor falló.
 * @param {Object} params - Parámetros de ejecución.
 * @param {HTMLElement} params.doRetweet - Botón nativo de retweet desmarcado.
 * @param {string} params.color - Color de depuración visual.
 * @returns {Promise<boolean|number>} Retorna 0 si los botones de confirmación no aparecen, true si funciona.
 */
async function ejecutaDoRetweets(params) {
  let canContinue = false;
  try {
    console.log(`Ejecutando retweet de ajuste`, params.doRetweet);
    params.doRetweet.click();
    await wait(PARAMETROS.delays.esperaProcesamiento);
    const elementsDoRetweetConfirm = document.querySelectorAll(
      PARAMETROS.selectores.retweetConfirm
    );
    if (!elementsDoRetweetConfirm.length) return 0;
    for (const c of elementsDoRetweetConfirm) {
      c.style.backgroundColor = params.color;
      c.click();
      await wait(PARAMETROS.delays.esperaProcesamiento);
    }
    canContinue = true;
  } catch (error) {
    console.error('Error en ejecutaDoRetweets:', error);
  }
  return canContinue;
}

// ==========================================
// --- INTERFAZ DE NAVEGACIÓN Y SCROLL -------
// ==========================================

/**
 * Lanza una ventana modal nativa de confirmación (`confirm`) para pausar el proceso automático y dar control al usuario.
 * @param {Object} params - Parámetros de la ventana.
 * @param {string} params.confirmarCase - Identificador de texto del caso a mostrar.
 * @returns {number} Retorna 1 si el usuario presiona "Aceptar", o 0 si presiona "Cancelar".
 */
function Confirmar({ confirmarCase }) {
  let text = '';
  if (confirmarCase === 'Continuar') {
    text = '¿Desea continuar con el siguiente bloque de eliminación?';
  }
  return confirm(text) ? 1 : 0;
}

/**
 * Desplaza sutilmente la pantalla en sentido inverso para forzar el redibujado de la interfaz de X
 * cuando se detecta un estancamiento en la carga dinámica del feed.
 * @returns {Promise<void>}
 */
async function forzarCargaDinamicaPorInercia() {
  console.log('[Seguridad] Forzando inercia de scroll para provocar reactividad...');
  window.scrollBy(0, -150);
  await wait(400);
  window.scrollTo(0, document.body.scrollHeight);
}

/**
 * IMPLEMENTACIÓN DEL PATRÓN REACTIVO (MutationObserver API)
 * * Este método rompe el enfoque tradicional de bucles lineales imperativos. En su lugar, suscribe
 * un observador reactivo directamente sobre el motor de renderizado del navegador (Gecko/Blink).
 * Escucha las mutaciones en tiempo real generadas por la arquitectura SPA de X conforme se desplaza la página.
 * * @param {Object} params - Configuración de datos del usuario, filtros e idiomas.
 * @returns {Promise<void>}
 */
async function iniciarObservadorReactivo(params) {
  // Nodo raíz del documento que encapsula el feed dinámico
  const targetNode = document.querySelector('main') || document.body;
  console.log('Iniciando patrón de reactividad sobre el DOM...');

  /**
   * MECANISMO WATCHDOG (Resguardo de Asincronía)
   * Si tras un scroll hacia abajo la red se ralentiza y el DOM no genera mutaciones de inserción,
   * el script quedaría congelado. Este temporizador actúa a los 5 segundos de inactividad absoluta,
   * llamando a una fuerza de inercia para despertar al framework de X.
   */
  const resetearWatchdogSeguridad = () => {
    if (watchdogTimer) clearTimeout(watchdogTimer);
    watchdogTimer = setTimeout(async () => {
      await forzarCargaDinamicaPorInercia();
    }, 5000);
  };

  /**
   * CALLBACK DE MUTACIÓN REPOSITORIO (API MutationObserver)
   * Función que el navegador invoca de forma nativa e inmediata cuando detecta cambios estructurales en el HTML de 'main'.
   * @param {MutationRecord[]} mutationsList - Lista nativa provista por el navegador con los registros de los cambios ocurridos.
   */
  const callbackMutaciones = async (mutationsList) => {
    let nuevosPostsDetectados = [];

    // Análisis de las mutaciones estructurales del DOM
    for (const mutation of mutationsList) {
      /**
       * Filtro Técnico: .type === 'childList' (Propiedad nativa del MutationRecord)
       * Aísla las mutaciones exclusivamente orientadas a la inserción o remoción física de nodos HTML.
       */
      if (mutation.type === 'childList' && mutation.addedNodes.length) {
        mutation.addedNodes.forEach((node) => {
          // Validar que el nodo inyectado sea de tipo ELEMENTO (Node.ELEMENT_NODE === 1) y no texto plano
          if (node.nodeType === Node.ELEMENT_NODE) {
            /**
             * Validación nativa: .matches() (API Element.prototype.matches)
             * Verifica si el elemento recién inyectado coincide exactamente con el selector de posts ('cellInnerDiv').
             */
            if (node.matches(PARAMETROS.selectores.cellInner)) {
              nuevosPostsDetectados.push(node);
            } else {
              // Si X inyectó un contenedor envoltorio secundario, buscamos sus descendientes internos válidos
              const hijosGrid = node.querySelectorAll(PARAMETROS.selectores.cellInner);
              hijosGrid.forEach((hijo) => nuevosPostsDetectados.push(hijo));
            }
          }
        });
      }
    }

    // Si se descubren nuevas celdas válidas en la mutación, se inicia su limpieza controlada
    if (nuevosPostsDetectados.length > 0) {
      if (watchdogTimer) clearTimeout(watchdogTimer); // Detiene el resguardo mientras modificamos el DOM de forma segura

      /**
       * CONTROL DE RECURSIVIDAD DESBORDADA: .disconnect() (API MutationObserver)
       * APAGADO TEMPORAL DETECTOR: Desconecta el observador antes de clickear o alterar los elementos.
       * Si el script simula clicks y borra posts con el radar encendido, provocaría mutaciones infinitas,
       * haciendo que el observador se llame a sí mismo de manera infinita hasta colapsar la memoria de la pestaña.
       */
      selectorObserver.disconnect();

      console.log(`[Reactivo] Lote de ${nuevosPostsDetectados.length} elementos detectados.`);
      for (const postNode of nuevosPostsDetectados) {
        await procesarNodoPost(postNode, params);
      }

      batchCounter++;

      // Evalúa los límites de scroll configurados para dar pausas al usuario
      if (batchCounter >= PARAMETROS.eliminPost.scrollNumber) {
        const continuar = Confirmar({ confirmarCase: 'Continuar' });
        if (continuar === 1) {
          batchCounter = 0;
        } else {
          if (watchdogTimer) clearTimeout(watchdogTimer);
          location.reload();
          return;
        }
      }

      // Desplaza la pantalla para inducir al motor de X a renderizar más contenido en el DOM
      window.scrollTo(0, document.body.scrollHeight);
      await wait(PARAMETROS.delays.esperaScroll);

      // Reactiva el radar una vez completadas las acciones lógicas y estabilizada la pantalla
      activarEscucha();
    }
  };

  /**
   * Instanciación nativa de la API MutationObserver pasándole el callback asíncrono.
   */
  selectorObserver = new MutationObserver(callbackMutaciones);

  /**
   * Método de activación nativo de la API: .observe()
   * Enciende el radar de escucha sobre el nodo raíz configurando las banderas estructurales:
   * - childList: true -> Monitorea inserción/remoción de nodos hijos directos.
   * - subtree: true    -> Propaga la vigilancia de forma profunda en todo el árbol de nodos descendientes.
   */
  function activarEscucha() {
    selectorObserver.observe(targetNode, { childList: true, subtree: true });
    resetearWatchdogSeguridad(); // Inicializa el resguardo asíncrono
  }

  // --- ESCANEO DE PRE-RENDERIZADO ---
  // Antes de esperar cambios futuros, procesamos lo que ya se encuentra renderizado en pantalla
  const elementosIniciales = document.querySelectorAll(PARAMETROS.selectores.cellInner);
  if (elementosIniciales.length) {
    for (const nodo of elementosIniciales) {
      await procesarNodoPost(nodo, params);
    }
    window.scrollTo(0, document.body.scrollHeight);
    await wait(PARAMETROS.delays.esperaScroll);
  }

  // Enciende formalmente la escucha reactiva asíncrona
  activarEscucha();
}

// ==========================================
// --- ORQUESTADOR PRINCIPAL (MAIN) ---------
// ==========================================

/**
 * Punto de entrada del script encargado de dirigir los flujos de automatización según el caso.
 * @param {Object} params - Objeto de parámetros del punto de entrada.
 * @param {number} [params.i=1] - Selector de flujo (1: Fotos, 2: Eliminar Posts/Retweets, 4: Forzar Re-Retweet)
 * @returns {Promise<void>}
 */
async function main({ i = 1 }) {
  const parametrosPasar = {
    language: PARAMETROS.language,
    userName: PARAMETROS.userName,
    ancestor: PARAMETROS.ancestor,
    colors: PARAMETROS.colors.col_post_01,
    modoRetweet: false,
    modoForceRetweet: false
  };

  if (i === 1) {
    await removePhotos({
      i: 25,
      j: 0,
      language: PARAMETROS.language,
      userName: PARAMETROS.userName
    });
  }
  if (i === 2) {
    parametrosPasar.modoRetweet = true;
    await iniciarObservadorReactivo(parametrosPasar);
  }
  if (i === 4) {
    parametrosPasar.colors = PARAMETROS.colors.col_post_02;
    parametrosPasar.modoForceRetweet = true;
    await iniciarObservadorReactivo(parametrosPasar);
  }
}

// Inicialización automática configurada para limpieza reactiva de posts y respuestas (Caso 2)
main({ i: 2 });
