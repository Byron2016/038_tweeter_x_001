/**
 * CONFIGURACIÓN GENERAL DEL SCRIPT
 * Centraliza selectores, textos de idioma, configuraciones de scroll y tiempos de espera.
 */
const PARAMETROS = {
  language: "es", 
  userName: "@userName en X", 
  ancestor: 6,
  colors: {
    col_post_01: "yellow", 
    col_post_02: "red",    
  },
  selectores: {
    caret: 'button[data-testid="caret"]',
    dropdown: 'div[data-testid="Dropdown"]',
    confirmDelete: 'button[data-testid="confirmationSheetConfirm"]',
    cellInner: 'div[data-testid="cellInnerDiv"]',
    unretweetConfirm: 'div[data-testid="unretweetConfirm"]',
    retweetConfirm: 'div[data-testid="retweetConfirm"]',
    retweetBtn: 'button[data-testid="retweet"]',
    unretweetBtn: 'button[data-testid="unretweet"]',
    timeline: 'div[data-testid="cellInnerDiv"]' // Usamos el mismo selector para rastrear adiciones
  },
  textToSearch: {
    es: "Eliminar",
    en: "Delete",
  },
  eliminPost: {
    scrollNumber: 2, // Ahora representará cuántas cargas/lotes procesar antes de preguntar
  },
  delays: {
    clickAccion: 800,         // Optimizado
    esperaConfirmar: 1200,     // Optimizado
    esperaProcesamiento: 1500, // Optimizado
    esperaScroll: 2500         // Tiempo adaptativo mucho menor para reactividad
  }
};

// [MANTENER AQUÍ TUS FUNCIONES DE UTILIDAD: wait, findParent, obtenerTextoMenu, nextPhoto, findUserCaret, findCaretDos, removePhotos]

// ==========================================================
// --- MÓDULO REACTIVO DE PROCESAMIENTO DE POSTS ------------
// ==========================================================

// Variable global para controlar la instancia del Observer
let selectorObserver = null;
let batchCounter = 0;

/**
 * Procesa un nodo cellInnerDiv específico de forma aislada.
 * Desacopla la lógica de lectura del barrido global del documento.
 */
async function procesarNodoPost(cellNode, params) {
  const text = cellNode.textContent;
  if (!text) return;

  // Caso 1: Es un Post realizado por el usuario
  if (text.includes(params.userName)) {
    console.log("Post propio detectado reactivamente: ", text.substring(0, 60) + "...");
    const elementsCaret = cellNode.querySelectorAll(PARAMETROS.selectores.caret);
    if (elementsCaret.length) {
      elementsCaret[0].style.backgroundColor = params.colors;
      await ejecuteDelete({
        userCaret: elementsCaret[0],
        language: params.language,
      });
      await wait(PARAMETROS.delays.clickAccion);
    }
  } 
  // Caso 2: Es un Retweet
  else if (params.modoRetweet && text.includes("Reposteaste")) {
    console.log("Retweet detectado reactivamente: ");
    const elementsButtonUnRetweet = cellNode.querySelectorAll(PARAMETROS.selectores.unretweetBtn);
    if (elementsButtonUnRetweet.length) {
      elementsButtonUnRetweet[0].style.backgroundColor = params.colors;
      await ejecutaDeleteRetweets({
        unRetweet: elementsButtonUnRetweet[0],
        language: params.language,
        color: params.colors
      });
      await wait(PARAMETROS.delays.clickAccion);
    }
  }
  // Caso 4: Forzar Re-Retweet (Corrección de estado)
  else if (params.modoForceRetweet && text.includes("Reposteaste")) {
    console.log("Forzando re-retweet reactivamente...");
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

// [MANTENER AQUÍ TUS FUNCIONES DE EJECUCIÓN AJUSTADAS: ejecutaDeleteRetweets, ejecuteDelete, ejecutaDoRetweets, Confirmar]

/**
 * ORQUESTADOR REACTIVO CON MUTATIONOBSERVER
 * Reemplaza los bucles while infinitos basados en tiempos de scroll rígidos.
 */
async function iniciarObservadorReactivo(params) {
  // Localizar el contenedor principal de la timeline de X
  const targetNode = document.querySelector('main') || document.body;
  
  console.log("Iniciando patrón de reactividad sobre el DOM...");

  const callbackMutaciones = async (mutationsList) => {
    let nuevosPostsDetectados = [];

    // Filtrar el árbol de mutaciones buscando inserciones de cellInnerDiv
    for (const mutation of mutationsList) {
      if (mutation.type === 'childList' && mutation.addedNodes.length) {
        mutation.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            // Si el nodo es directamente el cellInnerDiv o contiene uno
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

    // Si se encontraron nuevos elementos en el DOM, se procesan pausando el Observer
    if (nuevosPostsDetectados.length > 0) {
      // 1. Pausar la escucha para evitar cascadas reactivas por nuestras propias acciones
      selectorObserver.disconnect();
      console.log(`[Reactivo] Procesando lote de ${nuevosPostsDetectados.length} elementos detectados.`);

      for (const postNode of nuevosPostsDetectados) {
        await procesarNodoPost(postNode, params);
      }

      batchCounter++;

      // Evaluar si es momento de solicitar confirmación de bloque al usuario
      if (batchCounter >= PARAMETROS.eliminPost.scrollNumber) {
        const continuar = Confirmar({ confirmarCase: "Continuar" });
        if (continuar === 1) {
          batchCounter = 0;
        } else {
          console.log("Script detenido por el usuario.");
          location.reload();
          return;
        }
      }

      // 2. Provocar el scroll de manera controlada para forzar a X a renderizar el siguiente lote
      window.scrollTo(0, document.body.scrollHeight);
      await wait(PARAMETROS.delays.esperaScroll);

      // 3. Reanudar la observación reactiva en el nuevo estado del DOM
      activarEscucha();
    }
  };

  selectorObserver = new MutationObserver(callbackMutaciones);

  function activarEscucha() {
    selectorObserver.observe(targetNode, {
      childList: true,
      subtree: true
    });
  }

  // Ejecución del primer barrido manual sobre los elementos que ya estaban renderizados al cargar
  const elementosIniciales = document.querySelectorAll(PARAMETROS.selectores.cellInner);
  if (elementosIniciales.length) {
    console.log(`Procesando barrido inicial de ${elementosIniciales.length} elementos.`);
    for (const nodo of elementosIniciales) {
      await procesarNodoPost(nodo, params);
    }
    window.scrollTo(0, document.body.scrollHeight);
    await wait(PARAMETROS.delays.esperaScroll);
  }

  // Encender el motor reactivo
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
    // Las fotos mantienen su indexación predictiva (sección nativa diferente)
    await removePhotos({ i: 25, j: 0, language: PARAMETROS.language, userName: PARAMETROS.userName });
  }
  if (i === 2) {
    // Configuración para eliminación normal de Posts y Retweets
    parametrosPasar.modoRetweet = true;
    await iniciarObservadorReactivo(parametrosPasar);
  }
  if (i === 4) {
    // Configuración para corrección de estados estancados (Re-Retweet)
    parametrosPasar.colors = PARAMETROS.colors.col_post_02;
    parametrosPasar.modoForceRetweet = true;
    await iniciarObservadorReactivo(parametrosPasar);
  }
}

// Inicialización
main({ i: 2 });