import './app.css';

import createToolbar, {
  LOAD_ICON,
  SAVE_ICON,
  CENTER_ICON
} from 'bpmn-js-toolbar';

import { DIAGRAM_TYPES, UmlModeler, UmlModdle, UmlViewer } from '../lib/uml.js';

import stateMachinePreviewXML from './previews/state-machine.uml?raw';
import classPreviewXML from './previews/class.uml?raw';
import componentPreviewXML from './previews/component.uml?raw';
import deploymentPreviewXML from './previews/deployment.uml?raw';
import packagePreviewXML from './previews/package.uml?raw';
import sequencePreviewXML from './previews/sequence.uml?raw';
import activityPreviewXML from './previews/activity.uml?raw';
import useCasePreviewXML from './previews/use-case.uml?raw';

// small models shown on the start screen, by diagram type
const PREVIEWS = {
  'state-machine': stateMachinePreviewXML,
  'class': classPreviewXML,
  'component': componentPreviewXML,
  'deployment': deploymentPreviewXML,
  'package': packagePreviewXML,
  'sequence': sequencePreviewXML,
  'activity': activityPreviewXML,
  'use-case': useCasePreviewXML
};

// examples, published along with the app (see .github/workflows/deploy.yml)
const EXAMPLES = {
  'state-machine': 'examples/state-machine/door.uml',
  'class': 'examples/class/bank.uml',
  'component': 'examples/component/webshop.uml',
  'deployment': 'examples/deployment/shop.uml',
  'package': 'examples/package/shop.uml',
  'sequence': 'examples/sequence/login.uml',
  'activity': 'examples/activity/order.uml',
  'use-case': 'examples/use-case/shop.uml'
};

const LOCKED_ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
const UNLOCKED_ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';

const DISCARD_ICON = '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';

const PICKER_ID = 'uml-js';
const UML_TYPES = [ { description: 'UML model', accept: { 'application/xml': [ '.uml', '.xmi', '.xml' ] } } ];

const canvasElement = document.querySelector('#canvas');
const startScreen = document.querySelector('#start');
const restoreLink = document.querySelector('#restore');
const viewsNav = document.querySelector('#views');

const modeler = new UmlModeler({ container: canvasElement });

// the model shown read-only while locked (see #setLocked), a copy of the model of the modeler,
// which is kept along with the undo history of its diagrams
const viewer = new UmlViewer();

let locked = false;

/**
 * @return {UmlModeler|UmlViewer} the modeler, or the viewer while locked
 */
function shown() {
  return locked ? viewer : modeler;
}

let fileName = 'diagram';

// whether the model is discarded (see #discard), but can be restored
let discarded = false;

// diagrams shown before, which keep where they were scrolled and zoomed to
const shownViews = new WeakSet();

for (const manager of [ modeler, viewer ]) {
  manager.on('views.changed', ({ views, activeView }) => {

    // the modeler changes while locked only when a model is opened, and is shown as the viewer was
    if (manager !== shown()) {
      return;
    }

    // diagrams are centered when first shown, e.g. after drilling down
    if (activeView && !shownViews.has(activeView)) {
      shownViews.add(activeView);

      center();
    }

    focusCanvas();

    updateTabs(views, activeView);
  });
}


// tabs //////////

// the tab of each view, kept as long as the view exists, so that double clicks reach it
const tabs = new Map();

// distance the pointer moves before a tab is dragged rather than clicked
const TAB_DRAG_THRESHOLD = 5;

/**
 * One tab per diagram of models with several, for opening it, renaming it
 * (double click), deleting it (trash, on the tab of the diagram shown) and
 * moving it among the others (drag); only for opening it while locked.
 */
function updateTabs(views, activeView) {
  viewsNav.hidden = views.length < 2;

  for (const view of tabs.keys()) {
    if (!views.includes(view)) {
      tabs.delete(view);
    }
  }

  const elements = views.map(view => {
    let tab = tabs.get(view);

    if (!tab) {
      tabs.set(view, tab = createTab(view));
    }

    const nameButton = tab.querySelector('.name');

    nameButton.textContent = view.name;
    nameButton.title = locked ? '' : 'Double click to rename';

    tab.classList.toggle('active', view === activeView);

    return tab;
  });

  // keep tabs in place unless diagrams were added or removed
  if (elements.some((tab, index) => viewsNav.children[index] !== tab) || viewsNav.children.length !== elements.length) {
    viewsNav.replaceChildren(...elements);
  }
}

function createTab(view) {
  const tab = document.createElement('div');

  tab.className = 'tab';
  tab.innerHTML = `<button class="name"></button><button class="delete" title="Delete diagram">${ DISCARD_ICON }</button>`;

  const nameButton = tab.querySelector('.name');

  nameButton.addEventListener('click', () => {

    // released after dragging the tab
    if (tab.dragged) {
      tab.dragged = false;

      return;
    }

    if (view === shown().getActiveView()) {
      focusCanvas();
    } else {
      shown().open(view);
    }
  });

  nameButton.addEventListener('dblclick', () => {
    if (!locked) {
      editTabName(tab, view);
    }
  });

  // undone in the diagram shown then
  tab.querySelector('.delete').addEventListener('click', () => modeler.deleteView(view));

  tab.addEventListener('pointerdown', event => dragTab(event, tab, view));

  return tab;
}

/**
 * Moves a tab, and the diagram it shows, to where it is dropped among the tabs,
 * marking the place while dragging; undone in the diagram shown then.
 */
function dragTab(event, tab, view) {
  if (locked || event.button !== 0 || event.target.closest('input, .delete')) {
    return;
  }

  const startX = event.clientX;

  let index = -1;

  tab.dragged = false;

  function move(event) {
    if (!tab.dragged && Math.abs(event.clientX - startX) < TAB_DRAG_THRESHOLD) {
      return;
    }

    tab.dragged = true;
    tab.classList.add('dragging');

    index = getTabDropIndex(event.clientX);

    markTabDrop(index);
  }

  function end() {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);

    tab.classList.remove('dragging');
    markTabDrop(-1);

    if (!tab.dragged) {
      return;
    }

    const from = modeler.getViews().indexOf(view);

    // the index among the tabs without the one moved
    modeler.moveView(view, index > from ? index - 1 : index);
  }

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

/**
 * @param {number} x
 *
 * @return {number} the index among the tabs to drop a tab before, the number of tabs to drop it after the last
 */
function getTabDropIndex(x) {
  const elements = [ ...viewsNav.children ];

  const index = elements.findIndex(element => {
    const { left, width } = element.getBoundingClientRect();

    return x < left + width / 2;
  });

  return index === -1 ? elements.length : index;
}

function markTabDrop(index) {
  const elements = [ ...viewsNav.children ];

  elements.forEach((element, i) => {
    element.classList.toggle('drop-before', i === index);
    element.classList.toggle('drop-after', i === elements.length - 1 && index === elements.length);
  });
}

/**
 * Edits the name of a diagram and of the activity or state machine it shows in place,
 * confirmed with Enter or by clicking elsewhere, cancelled with Escape.
 */
function editTabName(tab, view) {
  const nameButton = tab.querySelector('.name');

  const input = document.createElement('input');

  input.value = view.name;
  input.size = Math.max(view.name.length, 4);

  let done = false;

  function finish(confirmed) {
    if (done) {
      return;
    }

    done = true;

    const name = input.value.trim();

    input.remove();
    nameButton.hidden = false;

    if (confirmed && name && name !== view.name) {
      modeler.renameView(view, name);
    } else {
      focusCanvas();
    }
  }

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      finish(true);
    } else if (event.key === 'Escape') {
      finish(false);
    }
  });

  input.addEventListener('input', () => {
    input.size = Math.max(input.value.length, 4);
  });

  input.addEventListener('blur', () => finish(true));

  nameButton.hidden = true;
  tab.insertBefore(input, nameButton);

  input.focus();
  input.select();
}


async function openXML(xml, name) {
  try {
    const { warnings } = await modeler.importXML(xml);

    if (locked) {
      await viewer.importXML(xml);
    }

    fileName = name.replace(/\.[^.]+$/, '');
    document.title = `${ fileName }.uml - UML.js`;

    if (warnings.length) {
      console.warn('import warnings', warnings);
    }

    startScreen.hidden = true;

    // a new model replaces the discarded one
    setDiscarded(false);

    center();

    toolbar.setFileName(fileName);
    setModelButtonsEnabled(true);
  } catch (error) {
    console.error(`failed to open ${ name }`, error);
  }
}

/**
 * Keyboard shortcuts, e.g. Ctrl+Z, apply to the diagram focused, which clicking
 * buttons outside of it, e.g. tabs or drill-down buttons, does not.
 */
function focusCanvas() {
  const diagram = shown().getActiveViewer();

  if (diagram) {
    diagram.get('canvas').focus();
  }
}

function center() {
  const diagram = shown().getActiveViewer();

  if (!diagram) {
    return;
  }

  const canvas = diagram.get('canvas');
  const { inner, outer } = canvas.viewbox();

  // empty diagrams as diagram-js fits them
  if (!inner.width || !inner.height) {
    canvas.zoom('fit-viewport', 'auto');

    return;
  }

  // scaled to fill the space, also up, which diagram-js does not (fit-viewport),
  // but small diagrams, e.g. of a single element, at most to twice their size
  const scale = Math.min(
    (outer.width - 2 * CENTER_PADDING) / inner.width,
    (outer.height - 2 * CENTER_PADDING) / inner.height,
    MAX_CENTER_SCALE
  );

  canvas.viewbox({
    x: inner.x + inner.width / 2 - outer.width / scale / 2,
    y: inner.y + inner.height / 2 - outer.height / scale / 2,
    width: outer.width / scale,
    height: outer.height / scale
  });
}

// space around the diagram when centered, in pixels on screen
const CENTER_PADDING = 20;

// how far centering scales diagrams up
const MAX_CENTER_SCALE = 2;


// locking //////////

/**
 * Shows the model read-only, in a viewer, or for editing again. Locking shows a copy of the
 * model in the viewer; unlocking shows the modeler again, unchanged and with its undo history.
 * Both show the diagram the other showed, scrolled and zoomed alike.
 *
 * @param {boolean} value
 */
async function setLocked(value) {
  if (value === locked) {
    return;
  }

  const from = shown();
  const to = value ? viewer : modeler;

  const fromView = from.getActiveView();
  const viewbox = from.getActiveViewer() && from.getActiveViewer().get('canvas').viewbox();

  from.detach();
  to.attachTo(canvasElement);

  locked = value;

  document.body.classList.toggle('locked', locked);

  toolbar.setPressed('lock', locked);

  const lockButton = toolbar.element.querySelector('[data-action="lock"]');

  lockButton.innerHTML = locked ? LOCKED_ICON : UNLOCKED_ICON;
  lockButton.title = locked ? 'Unlock for editing' : 'Lock for viewing';

  const url = new URL(window.location.href);

  if (locked) {
    url.searchParams.set('mode', 'view');
  } else {
    url.searchParams.delete('mode');
  }

  window.history.replaceState(null, '', url);

  // no model yet, e.g. when opening one locked
  if (!modeler.getDocument()) {
    return;
  }

  if (locked) {
    const { xml } = await modeler.saveXML();

    await viewer.importXML(xml);
  }

  // diagrams added while locked, e.g. by drilling down, are not in the modeler
  const view = fromView && to.getViews().find(view => view.id === fromView.id) || to.getActiveView();

  if (view && view !== to.getActiveView()) {
    await to.open(view);
  }

  shownViews.add(to.getActiveView());

  if (viewbox) {
    to.getActiveViewer().get('canvas').viewbox(viewbox);
  }

  updateTabs(to.getViews(), to.getActiveView());

  focusCanvas();
}


// start screen //////////

/**
 * One tile per diagram type, previewing a small model of that type.
 * A click opens a new, empty diagram of the type, the link below
 * the tile the example of the type.
 */
async function createStartScreen() {
  const tiles = startScreen.querySelector('.tiles');

  for (const diagramType of DIAGRAM_TYPES) {
    const column = document.createElement('div');

    column.className = 'tile-column';

    const tile = document.createElement('button');

    tile.className = 'tile';
    tile.dataset.type = diagramType.id;
    tile.innerHTML = `<div class="preview"></div><span class="name">${ diagramType.name }</span>`;
    tile.addEventListener('click', () => openXML(diagramType.createXML(), 'diagram.uml'));

    column.appendChild(tile);

    const example = EXAMPLES[diagramType.id];

    if (example) {
      const link = document.createElement('a');

      link.className = 'example';
      link.href = `?src=${ example }`;
      link.textContent = 'Load example';
      link.addEventListener('click', event => {
        event.preventDefault();

        openURL(example);
      });

      column.appendChild(link);
    }

    tiles.appendChild(column);

    const xml = PREVIEWS[diagramType.id];

    if (xml) {
      await showPreview(tile.querySelector('.preview'), diagramType, xml);
    }
  }
}

async function showPreview(container, diagramType, xml) {
  const moddle = new UmlModdle();

  const { document } = await moddle.fromXML(xml);

  const diagram = document.contents.find(element => element.$instanceOf && element.$instanceOf(diagramType.diType));

  const viewer = new diagramType.Viewer({ container, moddle });

  await viewer.open(diagram);

  const canvas = viewer.get('canvas');

  // fit, leaving a margin
  canvas.zoom('fit-viewport', 'auto');
  canvas.zoom(canvas.zoom() * 0.85, 'auto');
}


// toolbar //////////

/**
 * The on-canvas file and view toolbar of the BPMN workbench, bpmn-js-toolbar
 * (https://github.com/bpmn-os/bpmn-js-toolbar). It is handed a
 * modeler-like object that delegates to the diagram shown; loading and saving
 * are replaced by versions for UML files.
 *
 * Without a model, all buttons but load are disabled.
 */
const toolbar = createToolbar({
  get: (name) => {
    const diagram = shown().getActiveViewer();

    if (diagram) {
      return diagram.get(name);
    }

    if (name === 'canvas') {
      return { getContainer: () => canvasElement };
    }

    throw new Error('no diagram shown');
  },
  importXML: (xml) => openXML(xml, fileName),
  saveXML: (options) => modeler.saveXML(options),
  saveSVG: () => shown().saveSVG()
}, {
  container: canvasElement,
  fileName,
  buttons: {
    'load': { icon: LOAD_ICON, title: 'Load UML model', action: load },
    'save': { icon: SAVE_ICON, title: 'Save UML model', action: save },
    'discard': { icon: DISCARD_ICON, title: 'Discard model', action: discard },
    'center': { icon: CENTER_ICON, title: 'Center', action: center },
    'lock': { icon: UNLOCKED_ICON, type: 'toggle', title: 'Lock for viewing', action: value => setLocked(value) }
  },
  configurations: {
    uml: [ 'load', 'save', 'export', 'center', 'zoom-in', 'zoom-out', 'lock', 'discard' ]
  },
  configuration: 'uml'
});

setModelButtonsEnabled(false);

// shown where bpmn-js shows its bpmn.io logo, linking to the project
const repoLink = document.createElement('a');

repoLink.className = 'repo-link';
repoLink.textContent = 'UML.js';
repoLink.href = 'https://github.com/uml-js/uml-js';
repoLink.target = '_blank';
repoLink.rel = 'noopener';
repoLink.title = 'UML.js on GitHub';

toolbar.element.appendChild(repoLink);

function setModelButtonsEnabled(enabled) {
  for (const button of toolbar.element.querySelectorAll('button')) {
    if (button.dataset.action !== 'load') {
      button.disabled = !enabled;
    }
  }
}

/**
 * Back to the start screen. The model is kept (with the undo history of its
 * diagrams), so that it can be restored until another model is opened.
 */
function discard() {
  startScreen.hidden = false;
  viewsNav.hidden = true;

  document.title = 'UML.js';

  setModelButtonsEnabled(false);
  setDiscarded(true);
}

function restore() {
  startScreen.hidden = true;
  viewsNav.hidden = shown().getViews().length < 2;

  document.title = `${ fileName }.uml - UML.js`;

  setModelButtonsEnabled(true);
  setDiscarded(false);
}

function setDiscarded(value) {
  discarded = value;

  restoreLink.parentNode.hidden = !discarded;
}

restoreLink.addEventListener('click', event => {
  event.preventDefault();

  if (discarded) {
    restore();
  }
});

async function load() {
  if (typeof window.showOpenFilePicker === 'function') {
    try {
      const [ handle ] = await window.showOpenFilePicker({ id: PICKER_ID, types: UML_TYPES });
      const file = await handle.getFile();

      await openXML(await file.text(), file.name);
    } catch (error) {
      ignoreAbort(error);
    }

    return;
  }

  const input = document.createElement('input');

  input.type = 'file';
  input.accept = '.uml,.xmi,.xml';
  input.addEventListener('change', async () => {
    const file = input.files[0];

    if (file) {
      await openXML(await file.text(), file.name);
    }
  });

  input.click();
}

async function save() {
  const { xml } = await modeler.saveXML({ format: true });

  const suggestedName = `${ fileName }.uml`;

  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({ id: PICKER_ID, suggestedName, types: UML_TYPES });
      const writable = await handle.createWritable();

      await writable.write(xml);
      await writable.close();
    } catch (error) {
      ignoreAbort(error);
    }

    return;
  }

  const link = document.createElement('a');

  link.href = URL.createObjectURL(new Blob([ xml ], { type: 'application/xml' }));
  link.download = suggestedName;
  link.click();

  URL.revokeObjectURL(link.href);
}

function ignoreAbort(error) {
  if (error && error.name !== 'AbortError') {
    console.error(error);
  }
}


// small screens //////////

// disabled for now, the app behaves well enough on small and touch screens

// // windows too small for palette, toolbar and diagram
// const smallScreen = window.matchMedia('(max-width: 959px), (max-height: 599px)');
// const smallScreenNotice = document.querySelector('#small-screen');
//
// // dismissed until the page is loaded again
// let smallScreenDismissed = false;
//
// function updateSmallScreenNotice() {
//   smallScreenNotice.hidden = !smallScreen.matches || smallScreenDismissed;
// }
//
// smallScreenNotice.querySelector('button').addEventListener('click', () => {
//   smallScreenDismissed = true;
//   updateSmallScreenNotice();
// });
//
// smallScreen.addEventListener('change', updateSmallScreenNotice);
//
// updateSmallScreenNotice();


// touch //////////

/**
 * Panning with one finger and zooming with two on the diagram, which diagram-js
 * only does with a mouse. Taps still select, as the browser follows them with
 * mouse events; mouse and pen are left to diagram-js.
 */
const IGNORED_FOR_TOUCH = '.djs-palette, .djs-context-pad, .djs-popup, .djs-direct-editing-parent';

// position of each finger on the diagram, by pointer id
const touches = new Map();

canvasElement.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'touch' || !event.target.closest('.djs-container') || event.target.closest(IGNORED_FOR_TOUCH)) {
    return;
  }

  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
});

canvasElement.addEventListener('pointermove', (event) => {
  const previous = touches.get(event.pointerId);
  const diagram = shown().getActiveViewer();

  if (!previous || !diagram) {
    return;
  }

  const canvas = diagram.get('canvas');
  const current = { x: event.clientX, y: event.clientY };

  if (touches.size === 1) {
    canvas.scroll({ dx: current.x - previous.x, dy: current.y - previous.y });
  } else if (touches.size === 2) {
    const other = [ ...touches ].find(([ id ]) => id !== event.pointerId)[1];

    const previousDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
    const distance = Math.hypot(current.x - other.x, current.y - other.y);

    const rect = canvas.getContainer().getBoundingClientRect();

    const previousCenter = { x: (previous.x + other.x) / 2, y: (previous.y + other.y) / 2 };
    const center = { x: (current.x + other.x) / 2, y: (current.y + other.y) / 2 };

    canvas.scroll({ dx: center.x - previousCenter.x, dy: center.y - previousCenter.y });

    // within the zoom range of diagram-js' mouse wheel zooming
    if (previousDistance > 0) {
      const scale = Math.min(4, Math.max(0.2, canvas.zoom() * distance / previousDistance));

      canvas.zoom(scale, { x: center.x - rect.left, y: center.y - rect.top });
    }
  }

  touches.set(event.pointerId, current);
});

for (const type of [ 'pointerup', 'pointercancel' ]) {
  canvasElement.addEventListener(type, (event) => touches.delete(event.pointerId));
}


// drag and drop, deep linking //////////

document.body.addEventListener('dragover', event => event.preventDefault());

document.body.addEventListener('drop', async (event) => {
  event.preventDefault();

  const file = event.dataTransfer.files[0];

  if (file) {
    openXML(await file.text(), file.name);
  }
});

/**
 * @param {string} url of a model
 */
async function openURL(url) {
  const response = await fetch(url);

  if (response.ok) {
    await openXML(await response.text(), url.split('/').pop());
  } else {
    console.error(`failed to load ${ url }: ${ response.status }`);
  }
}

// for debugging
window.modeler = modeler;
window.viewer = viewer;

createStartScreen().then(async () => {
  const params = new URL(window.location.href).searchParams;

  // ?mode=view opens models locked, for viewing
  if (params.get('mode') === 'view') {
    await setLocked(true);
  }

  // optional deep linking, as in the BPMN workbench: ?src=<url> opens a model on startup
  const src = params.get('src');

  if (!src) {
    return;
  }

  await openURL(src);
});
