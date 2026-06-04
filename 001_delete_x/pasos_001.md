# Incorporación del Patrón de Reactividad en Scripts de Automatización para X (Twitter)

Las interfaces web modernas (como la de X) se construyen sobre Single Page Applications (SPA) altamente dinámicas. Cuando un script automatizado depende exclusivamente de temporizadores ciegos (`setInterval` o `setTimeout`), suele sufrir problemas de sincronización, consumo innecesario de recursos o fallos si la red se ralentiza.

La solución óptima para interactuar con este tipo de plataformas en la consola del navegador es migrar hacia un **patrón de reactividad** utilizando la API nativa **`MutationObserver`**.

---

## 1. ¿Qué es y por qué usar un enfoque reactivo?

- **El enfoque tradicional (No reactivo):** Utiliza un bucle que ejecuta un scroll y espera un tiempo arbitrariamente largo (por ejemplo, 10 segundos) para intentar capturar nuevos elementos en el DOM. Si los elementos tardan más en cargar, el script falla; si cargan antes, se pierde tiempo valioso.
- **El enfoque reactivo (`MutationObserver`):** El script se convierte en un "oyente pasivo". Se suscribe a los cambios del árbol del DOM y se activa de forma inmediata e idónea en el milisegundo exacto en que X renderiza un nuevo bloque de posts (`cellInnerDiv`).

### Ventajas operativas:

1. **Eficiencia de CPU:** El navegador no gasta ciclos buscando elementos continuamente cuando la pantalla está estática.
2. **Precisión Quirúrgica:** Elimina las condiciones de carrera (_race conditions_) donde el script intenta hacer clic en un botón que el framework de la página ya destruyó o reemplazó.
3. **Fluidez Adaptativa:** El scroll y la carga de nuevos elementos actúan como el disparador natural del script, adaptándose a la velocidad de tu conexión y hardware.

---

## 2. Explicación paso a paso de la reestructuración del código

Para implementar este patrón sin romper las utilidades previas de tu script, se aplicaron los siguientes cambios estructurales:

1. **Mantener la configuración centralizada:** El objeto `PARAMETROS` se conserva para gestionar selectores e idiomas, pero se reducen drásticamente los tiempos muertos de espera (`delays.esperaScroll`).
2. **Descentralización en `procesarNodoPost`:** En lugar de realizar un barrido global de todo el documento con `querySelectorAll` en cada iteración, la lógica se aísla. Ahora se recibe de forma individual el contenedor exacto del post que acaba de "nacer" en la pantalla para analizarlo y destruyéndolo según corresponda (Post propio, Retweet o Re-Retweet).
3. **Control de reentrada (Desconexión/Reconexión):** Dado que las acciones del script (hacer clics, abrir modales, eliminar elementos) modifican el DOM, podrían provocar un bucle infinito de reacciones. Para evitarlo, el observador se **desconecta temporalmente** (`observer.disconnect()`) mientras se procesa un lote y se **reconecta** inmediatamente después de realizar el scroll.
4. **Scroll dirigido por eventos:** El script ya no asume un tiempo plano para bajar la página de forma ciega. Solo ejecuta un scroll hacia abajo como consecuencia directa de haber terminado de limpiar el lote actual de elementos detectados.

---

## 3. Código Completo Refactorizado (Reactivo)

A continuación se presenta el script unificado e integrado con el patrón `MutationObserver`:

```javascript
/**
 * CONFIGURACIÓN GENERAL DEL SCRIPT
 * Centraliza selectores, textos de idioma, configuraciones de scroll y tiempos de espera.
 */
const PARAMETROS = {
  language: 'es',
  userName: '@userName en X',
  ancestor: 6,
  colors: {
    col_post_01: 'yellow',
    col_post_02: 'red'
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
    scrollNumber: 2
  },
  delays: {
    clickAccion: 800,
    esperaConfirmar: 1200,
    esperaProcesamiento: 1500,
    esperaScroll: 2500
  }
};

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
  return '';
}

function nextPhoto({ photoSecuential = 0, photoGridPos = 0 } = {}) {
  const elemToFind = `verticalGridItem-${photoSecuential}-profile-grid-${photoGridPos}`;
  const container = document.getElementById(elemToFind);
  if (!container) return null;
  const elemFinded = container.getElementsByTagName('a');
  return elemFinded.length ? elemFinded[0] : null;
}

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

let selectorObserver = null;
let batchCounter = 0;

async function procesarNodoPost(cellNode, params) {
  const text = cellNode.textContent;
  if (!text) return;

  if (text.includes(params.userName)) {
    console.log('Post propio detectado reactivamente: ', text.substring(0, 60) + '...');
    const elementsCaret = cellNode.querySelectorAll(PARAMETROS.selectores.caret);
    if (elementsCaret.length) {
      elementsCaret[0].style.backgroundColor = params.colors;
      await ejecuteDelete({ userCaret: elementsCaret[0], language: params.language });
      await wait(PARAMETROS.delays.clickAccion);
    }
  } else if (params.modoRetweet && text.includes('Reposteaste')) {
    console.log('Retweet detectado reactivamente.');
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
  } else if (params.modoForceRetweet && text.includes('Reposteaste')) {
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

async function ejecutaDeleteRetweets(params) {
  let canContinue = false;
  try {
    console.log(`Eliminando retweet`, params.unRetweet);
    params.unRetweet.click();
    await wait(PARAMETROS.delays.esperaProcesamiento);
    const elementsUnRetweetConfirm = document.querySelectorAll(
      PARAMETROS.selectores.unretweetConfirm
    );
    if (!elementsUnRetweetConfirm.length) return 0;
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

function Confirmar({ confirmarCase }) {
  let text = '';
  if (confirmarCase === 'Continuar') {
    text = '¿Desea continuar con el siguiente bloque de eliminación?';
  }
  return confirm(text) ? 1 : 0;
}

async function iniciarObservadorReactivo(params) {
  const targetNode = document.querySelector('main') || document.body;
  console.log('Iniciando patrón de reactividad...');

  const callbackMutaciones = async (mutationsList) => {
    let nuevosPostsDetectados = [];
    for (const mutation of mutationsList) {
      if (mutation.type === 'childList' && mutation.addedNodes.length) {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.matches(PARAMETROS.selectores.cellInner)) {
              nuevosPostsDetectados.push(node);
            } else {
              const hijosGrid = node.querySelectorAll(PARAMETROS.selectores.cellInner);
              hijosGrid.forEach((hijo) => nuevosPostsDetectados.push(hijo));
            }
          }
        });
      }
    }

    if (nuevosPostsDetectados.length > 0) {
      selectorObserver.disconnect();
      console.log(`[Reactivo] Lote de ${nuevosPostsDetectados.length} elementos.`);
      for (const postNode of nuevosPostsDetectados) {
        await procesarNodoPost(postNode, params);
      }
      batchCounter++;
      if (batchCounter >= PARAMETROS.eliminPost.scrollNumber) {
        const continuar = Confirmar({ confirmarCase: 'Continuar' });
        if (continuar === 1) {
          batchCounter = 0;
        } else {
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

main({ i: 2 });
```

# Explicación del Parámetro `mutationsList` en el Patrón de Reactividad

Dentro de la función `iniciarObservadorReactivo(params)`, la línea de código `const callbackMutaciones = async (mutationsList)` define el comportamiento del script ante los cambios del DOM. El parámetro **`mutationsList`** es la pieza clave que permite al script interactuar con la interfaz de manera reactiva.

---

## 1. ¿Qué es `mutationsList`?

`mutationsList` es un **arreglo (array) nativo de JavaScript** compuesto por objetos de tipo `MutationRecord`.

Cuando configuras un `MutationObserver` para escuchar los cambios de una página web, el navegador no ejecuta la función de aviso de forma individual por cada micro-cambio aislado, ya que esto saturaría el hilo principal de la pestaña (especialmente en plataformas de scroll infinito como X). En su lugar, el navegador agrupa todas las modificaciones que ocurren simultáneamente en un mismo ciclo de renderizado (un _tick_) y se las entrega juntas al script dentro de esta lista.

---

## 2. Estructura de la Información de una Mutación

Cada objeto (`MutationRecord`) contenido dentro de `mutationsList` describe detalladamente qué ocurrió en el árbol de nodos. Las propiedades más importantes que lee nuestro script son:

- **`type`**: Define la naturaleza del cambio. En nuestro desarrollo filtramos por el tipo `"childList"`, el cual indica que se han añadido o removido nodos hijos del árbol (la acción típica que realiza la Single Page Application de X al inyectar nuevos tweets en la _timeline_).
- **`addedNodes`**: Contiene una colección (`NodeList`) de los elementos HTML específicos que acaban de ser insertados en la pantalla. Es la fuente de donde extraemos los posts.
- **`target`**: El nodo contenedor del DOM donde sucedieron las inserciones o modificaciones.

---

## 3. Funcionamiento dentro del Script Automatizado

El script utiliza un bucle para inspeccionar el contenido de `mutationsList` y procesar únicamente los bloques de datos relevantes, ignorando el resto de cambios superficiales de la interfaz:

```javascript
// El navegador entrega el paquete con todas las mutaciones detectadas
for (const mutation of mutationsList) {
  // 1. Validación de seguridad: ¿Es una inserción de nodos hijos con elementos nuevos?
  if (mutation.type === 'childList' && mutation.addedNodes.length) {
    // 2. Analizamos cada uno de los nodos que se acaban de renderizar en el DOM
    mutation.addedNodes.forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        // 3. ¿El nodo coincide exactamente con la estructura de un post (cellInnerDiv)?
        if (node.matches(PARAMETROS.selectores.cellInner)) {
          nuevosPostsDetectados.push(node); // Lo añadimos al lote de limpieza
        } else {
          // Si X encapsuló los elementos en un contenedor mayor, buscamos los posts internamente
          const hijosGrid = node.querySelectorAll(PARAMETROS.selectores.cellInner);
          hijosGrid.forEach((hijo) => nuevosPostsDetectados.push(hijo));
        }
      }
    });
  }
}
```

# Explicación de la Naturaleza de `MutationObserver` en JavaScript

Al utilizar la instrucción `new MutationObserver(callbackMutaciones)`, estamos haciendo uso de una herramienta integrada directamente en el núcleo del lenguaje y el entorno de ejecución del navegador.

---

## 1. ¿Es `MutationObserver` propio de JavaScript?

**Sí, es completamente nativo.** No forma parte de ninguna librería externa (como jQuery o Axios) ni de frameworks modernos (como React, Angular o Vue). Es una **API estándar de la plataforma web** (Web API).

Al ser una característica nativa del navegador:

- **No requiere importaciones:** Está disponible globalmente en el entorno de ejecución bajo el objeto `window` (puedes acceder a él directamente escribiendo `MutationObserver`).
- **Soporte universal:** Es compatible con el 100% de los navegadores modernos (Chrome, Firefox, Edge, Safari, Brave, Opera) y está completamente estandarizado desde hace más de una década.

Técnicamente, aunque se escribe y ejecuta con código JavaScript, su especificación oficial pertenece al estándar del **DOM (Document Object Model)**, el cual es administrado por los organismos reguladores de la web (W3C y WHATWG).

---

## 2. Detalles Técnicos de la Sintaxis: El Constructor `new`

La línea de código implementada en el script es la siguiente:

```javascript
const selectorObserver = new MutationObserver(callbackMutaciones);
```
