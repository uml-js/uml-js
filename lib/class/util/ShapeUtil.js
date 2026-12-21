import { is } from '../../core/util/ModelUtil.js';

import { isCollapsedHeight } from './CompartmentUtil.js';


/**
 * Helpers for the boxes of a classifier in all class diagrams, which show the same
 * model element: their size follows its members, collapsed boxes keep showing the name only.
 */

/**
 * The class diagrams of the document, or the diagram shown without the manager of all diagrams.
 *
 * @param {Manager|null} manager the manager of all diagrams (see lib/uml.js)
 * @param {Canvas} canvas
 *
 * @return {ModdleElement[]}
 */
export function getClassDiagrams(manager, canvas) {
  const shown = canvas.getRootElement().di;

  if (!manager) {
    return [ shown ];
  }

  const diagrams = manager.getViews().filter(view => view.type === 'class').map(view => view.element);

  return diagrams.includes(shown) ? diagrams : [ shown, ...diagrams ];
}

/**
 * @param {ModdleElement[]} diagrams
 * @param {ModdleElement} bo a classifier
 *
 * @return {ModdleElement[]} the shapes of the classifier in the diagrams
 */
export function getClassifierDis(diagrams, bo) {
  const dis = [];

  const visit = owner => {
    for (const di of owner.get('ownedElement')) {
      if (is(di, 'umldi:UMLShape') && !is(di, 'umldi:UMLLabel') && di.bounds && di.get('modelElement')[0] === bo) {
        dis.push(di);
      }

      visit(di);
    }
  };

  diagrams.forEach(visit);

  return dis;
}

/**
 * Whether the boxes of a classifier are collapsed, before a change of the classifier
 * that changes the height of its name, e.g. into an interface.
 *
 * @param {ModdleElement[]} diagrams
 * @param {ModdleElement} bo
 *
 * @return {Map<ModdleElement, boolean>} by shape
 */
export function getCollapsedStates(diagrams, bo) {
  return new Map(getClassifierDis(diagrams, bo).map(di => [ di, isCollapsedHeight(bo, di.bounds.height) ]));
}

/**
 * @param {ModdleElement} di
 *
 * @return {ModdleElement} the diagram of a diagram element
 */
export function getDiagram(di) {
  while (di.$parent && !is(di, 'umldi:UMLDiagram')) {
    di = di.$parent;
  }

  return di;
}

/**
 * @param {Manager} manager the manager of all diagrams (see lib/uml.js)
 * @param {ModdleElement} bo a classifier
 *
 * @return {Object|undefined} the view of the detail diagram of a classifier: a class diagram of it
 */
export function getDetailView(manager, bo) {
  return manager.getViews().find(view => view.type === 'class' && view.element.get('modelElement')[0] === bo);
}

/**
 * All diagrams of the document, of any type, or the diagram shown without the manager of all diagrams.
 *
 * @param {Manager|null} manager the manager of all diagrams (see lib/uml.js)
 * @param {Canvas} canvas
 *
 * @return {ModdleElement[]}
 */
export function getDiagrams(manager, canvas) {
  const shown = canvas.getRootElement().di;

  if (!manager) {
    return [ shown ];
  }

  const diagrams = manager.getViews().map(view => view.element);

  return diagrams.includes(shown) ? diagrams : [ shown, ...diagrams ];
}

/**
 * Whether a model element is shown by a shape or an edge other than the given one,
 * in any of the diagrams; model elements shown nowhere are deleted.
 *
 * @param {ModdleElement[]} diagrams
 * @param {ModdleElement} bo
 * @param {ModdleElement} [except] the diagram element removed
 *
 * @return {boolean}
 */
export function isShownElsewhere(diagrams, bo, except) {
  const visit = owner => owner.get('ownedElement').some(di => {
    return (di !== except && !is(di, 'umldi:UMLLabel') && (is(di, 'umldi:UMLShape') || is(di, 'umldi:UMLEdge')) &&
      di.get('modelElement')[0] === bo) || visit(di);
  });

  return diagrams.some(visit);
}

/**
 * The model a model element belongs to.
 */
export function getModel(element) {
  while (element.$parent) {
    element = element.$parent;
  }

  return element;
}

const CLASSIFIER_TYPES = [ 'uml:Class', 'uml:Interface', 'uml:Enumeration' ];

/**
 * @param {ModdleElement} model
 *
 * @return {ModdleElement[]} the classes, interfaces and enumerations in the model, at any depth
 */
export function getModelClassifiers(model) {
  const classifiers = [];

  visitOwned(model, element => {
    if (CLASSIFIER_TYPES.some(type => is(element, type)) && element.$parent) {
      classifiers.push(element);
    }
  });

  return classifiers;
}

/**
 * The relationships shown as lines in class diagrams that a classifier takes part in,
 * with the classifiers they connect: associations from their first to their second end,
 * generalizations from the specific to the general classifier, interface realizations
 * from the class to the interface, dependencies from the client to the supplier.
 *
 * @param {ModdleElement} bo
 *
 * @return {Array<{ relationship: ModdleElement, source: ModdleElement, target: ModdleElement }>}
 */
export function getRelationships(bo) {
  return getModelRelationships(getModel(bo)).filter(({ source, target }) => source === bo || target === bo);
}

/**
 * @param {ModdleElement} model
 *
 * @return {Array<{ relationship: ModdleElement, source: ModdleElement, target: ModdleElement }>}
 */
export function getModelRelationships(model) {
  const relationships = [];

  const add = (relationship, source, target) => {
    if (source && target) {
      relationships.push({ relationship, source, target });
    }
  };

  visitOwned(model, element => {
    if (is(element, 'uml:Association')) {
      const ends = element.get('memberEnd');

      if (ends.length === 2) {
        add(element, ends[0].type, ends[1].type);
      }
    } else if (is(element, 'uml:Generalization')) {
      add(element, element.$parent, element.general);
    } else if (is(element, 'uml:InterfaceRealization')) {
      add(element, element.$parent, element.contract);
    } else if (is(element, 'uml:Dependency')) {
      add(element, element.get('client')[0], element.get('supplier')[0]);
    }
  });

  return relationships.filter(({ source, target }) => {
    return [ source, target ].every(end => CLASSIFIER_TYPES.some(type => is(end, type)));
  });
}

/**
 * Visit the model elements a model element owns, at any depth.
 */
function visitOwned(element, fn) {
  fn(element);

  for (const property of element.$descriptor.properties) {
    if (property.isReference || !property.isMany && !element.get(property.name)) {
      continue;
    }

    const value = element.get(property.name);

    for (const child of (property.isMany ? value : [ value ])) {
      if (child && child.$descriptor && child.$instanceOf && child.$instanceOf('uml:Element')) {
        visitOwned(child, fn);
      }
    }
  }
}
