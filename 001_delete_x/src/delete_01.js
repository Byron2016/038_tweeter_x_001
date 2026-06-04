/**
 * CONFIGURACIÓN GENERAL DEL SCRIPT
 * Centraliza selectores, textos de idioma, configuraciones de scroll y tiempos de espera.
 */
const PARAMETROS = {
  language: "es", // Idioma de la interfaz de X ("es" para español, "en" para inglés)
  userName: "@YoSoloYoYmiPers", // Reemplaza con el handle exacto del usuario a procesar
  ancestor: 6,
  colors: {
    col_post_01: "yellow", // Color de marcado para posts normales detectados
    col_post_02: "red",    // Color de marcado para el flujo de re-retweet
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
    es: "Eliminar",
    en: "Delete",
  },
  eliminPost: {
    scrollNumber: 2, // Número de lotes procesados antes de pedir confirmación al usuario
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

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function obtenerTextoMenu(nodoDropdown) {
  const menuItems = nodoDropdown.querySelectorAll('[role="menuitem"], div');
  for (const item of menuItems) {
    const texto = item.textContent?.trim();
    if (texto) return texto;
  }
  return "";
}

// ==========================================
// --- MÓDULO DE ELIMINACIÓN DE FOTOS -------
// ==========================================

function nextPhoto({ photoSecuential = 0, photoGridPos = 0 } = {}) {
  const elemToFind = `verticalGridItem-${photoSecuential}-profile-grid-${photoGridPos}`;
  const container = document.getElementById(elemToFind);
  if (!container) return null;
  const elemFinded = container.getElementsByTagName("a");
  return elemFinded.length ? elemFinded[0] : null;
}

function findUserCaret({ userName = "@userName", color = "yellow", ancestor = 2 } = {}) {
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

async function findCaretDos({ userCaret, language = "es" } = {}) {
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

async function removePhotos({ i = 60, j = 0, language = "es", userName = "@userName" } = {}) {
  const total = i;
  let next = nextPhoto({ photoSecuential: i, photoGridPos: j });
  while (next) {
    next.click();
    next.style.backgroundColor = "yellow";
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

let selectorObserver = null;
let batchCounter = 0;
let watchdogTimer = null; 

async function procesarNodoPost(cellNode, params) {
  // Si el nodo ya fue ocultado previamente en este lote, lo ignoramos
  if (cellNode.style.display === "none") return;
  
  const text = cellNode.textContent;
  if (!text) return;

  // Caso 1: Es un Post o una Respuesta realizada por tu usuario
  if (text.includes(params.userName)) {
    console.log("Post/Respuesta propia detectada reactivamente: ", text.substring(0, 60) + "...");
    const elementsCaret = cellNode.querySelectorAll(PARAMETROS.selectores.caret);
    if (elementsCaret.length) {
      elementsCaret[0].style.backgroundColor = params.colors;
      await ejecuteDelete({ userCaret: elementsCaret[0], language: params.language });
      await wait(PARAMETROS.delays.clickAccion);
      
      // Identificar si existe un post original arriba (el post en rojo de la imagen)
      const nodoAnterior = cellNode.previousElementSibling;
      if (nodoAnterior && nodoAnterior.matches(PARAMETROS.selectores.cellInner)) {
        console.log("[Interfaz] Ocultando el post original al que se respondió para liberar espacio.");
        nodoAnterior.style.display = "none";
      }

      // Ocultar tu propio comentario (el verde de la imagen)
      console.log("[Interfaz] Ocultando respuesta borrada.");
      cellNode.style.display = "none";
    }
  } 
  // Caso 2: Es una publicación compartida (Retweet)
  else if (params.modoRetweet && text.includes("Reposteaste")) {
    console.log("Retweet detectado reactivamente.");
    const elementsButtonUnRetweet = cellNode.querySelectorAll(PARAMETROS.selectores.unretweetBtn);
    if (elementsButtonUnRetweet.length) {
      elementsButtonUnRetweet[0].style.backgroundColor = params.colors;
      const exito = await ejecutaDeleteRetweets({ unRetweet: elementsButtonUnRetweet[0], language: params.language, color: params.colors });
      await wait(PARAMETROS.delays.clickAccion);
      
      if (exito) {
        console.log("[Interfaz] Ocultando retweet eliminado.");
        cellNode.style.display = "none";
      }
    }
  }
  // Caso 4: Forzar Re-Retweet (Corrección de estado)
  else if (params.modoForceRetweet && text.includes("Reposteaste")) {
    console.log("Forzando re-retweet reactivamente...");
    const elementsButtonDoRetweet = cellNode.querySelectorAll(PARAMETROS.selectores.retweetBtn);
    if (elementsButtonDoRetweet.length) {
      elementsButtonDoRetweet[0].style.backgroundColor = params.colors;
      await ejecutaDoRetweets({ doRetweet: elementsButtonDoRetweet[0], language: params.language, color: params.colors });
      await wait(PARAMETROS.delays.clickAccion);
    }
  }
}

async function ejecutaDeleteRetweets(params) {
  let canContinue = false;
  try {
    console.log(`Eliminando retweet`, params.unRetweet);
    params.unRetweet.click();
    await wait(PARAMETROS.delays.esperaProcesamiento);
    const elementsUnRetweetConfirm = document.querySelectorAll(PARAMETROS.selectores.unretweetConfirm);
    if (!elementsUnRetweetConfirm.length) return false;
    for (const c of elementsUnRetweetConfirm) {
      c.style.backgroundColor = params.color;
      c.click();
      await wait(PARAMETROS.delays.esperaProcesamiento);
    }
    canContinue = true;
  } catch (error) {
    console.error("Error en ejecutaDeleteRetweets:", error);
  }
  return canContinue;
}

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

async function ejecutaDoRetweets(params) {
  let canContinue = false;
  try {
    console.log(`Ejecutando retweet de ajuste`, params.doRetweet);
    params.doRetweet.click();
    await wait(PARAMETROS.delays.esperaProcesamiento);
    const elementsDoRetweetConfirm = document.querySelectorAll(PARAMETROS.selectores.retweetConfirm);
    if (!elementsDoRetweetConfirm.length) return 0;
    for (const c of elementsDoRetweetConfirm) {
      c.style.backgroundColor = params.color;
      c.click();
      await wait(PARAMETROS.delays.esperaProcesamiento);
    }
    canContinue = true;
  } catch (error) {
    console.error("Error en ejecutaDoRetweets:", error);
  }
  return canContinue;
}

// ==========================================
// --- INTERFAZ DE NAVEGACIÓN Y SCROLL -------
// ==========================================

function Confirmar({ confirmarCase }) {
  let text = "";
  if (confirmarCase === "Continuar") {
    text = "¿Desea continuar con el siguiente bloque de eliminación?";
  }
  return confirm(text) ? 1 : 0;
}

async function forzarCargaDinamicaPorInercia() {
  console.log("[Seguridad] Forzando inercia de scroll para provocar reactividad...");
  window.scrollBy(0, -150);
  await wait(400);
  window.scrollTo(0, document.body.scrollHeight);
}

async function iniciarObservadorReactivo(params) {
  const targetNode = document.querySelector('main') || document.body;
  console.log("Iniciando patrón de reactividad sobre el DOM...");

  const resetearWatchdogSeguridad = () => {
    if (watchdogTimer) clearTimeout(watchdogTimer);
    watchdogTimer = setTimeout(async () => {
      await forzarCargaDinamicaPorInercia();
    }, 5000);
  };

  const callbackMutaciones = async (mutationsList) => {
    let nuevosPostsDetectados = [];

    for (const mutation of mutationsList) {
      if (mutation.type === 'childList' && mutation.addedNodes.length) {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.matches(PARAMETROS.selectores.cellInner)) {
              nuevosPostsDetectados.push(node);
            } else {
              const hijosGrid = node.querySelectorAll(PARAMETROS.selectores.cellInner);
              hijosGrid.forEach(hijo => nuevosPostsDetectados.push(hijo));
            }
          }
        });
      }
    }

    if (nuevosPostsDetectados.length > 0) {
      if (watchdogTimer) clearTimeout(watchdogTimer); 
      selectorObserver.disconnect();
      
      console.log(`[Reactivo] Lote de ${nuevosPostsDetectados.length} elementos detectados.`);
      for (const postNode of nuevosPostsDetectados) {
        await procesarNodoPost(postNode, params);
      }

      batchCounter++;

      if (batchCounter >= PARAMETROS.eliminPost.scrollNumber) {
        const continuar = Confirmar({ confirmarCase: "Continuar" });
        if (continuar === 1) {
          batchCounter = 0;
        } else {
          if (watchdogTimer) clearTimeout(watchdogTimer);
          location.reload();
          return;
        }
      }

      window.scrollTo(0, document.body.scrollHeight);
      await wait(PARAMETROS.delays.esperaScroll);
      
      activarEscucha();
    }
  };

  selectorObserver = new MutationObserver(callbackMutaciones);

  function activarEscucha() {
    selectorObserver.observe(targetNode, { childList: true, subtree: true });
    resetearWatchdogSeguridad(); 
  }

  const elementosIniciales = document.querySelectorAll(PARAMETROS.selectores.cellInner);
  if (elementosIniciales.length) {
    for (const nodo of elementosIniciales) {
      await procesarNodoPost(nodo, params);
    }
    window.scrollTo(0, document.body.scrollHeight);
    await wait(PARAMETROS.delays.esperaScroll);
  }

  activarEscucha();
}

// ==========================================
// --- ORQUESTADOR PRINCIPAL (MAIN) ---------
// ==========================================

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
    await removePhotos({ i: 25, j: 0, language: PARAMETROS.language, userName: PARAMETROS.userName });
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

main({ i: 2 });