import { is } from '../../core/util/ModelUtil.js';

import { isClassifier } from '../util/ElementUtil.js';

import { getModel, getModelClassifiers, getRelationships } from '../util/ShapeUtil.js';

import { ICONS } from '../icons.js';

/**
 * ID of the popup menu to show classifiers of the model in the diagram.
 */
export const SHOW_MENU_ID = 'uml-show-classifier';


/**
 * Shows classifiers of the model in a diagram, e.g. ones shown in other diagrams:
 *
 *   * opened for the diagram (from the palette), all classifiers not shown, placed with the mouse
 *   * opened for a classifier (from the context pad), the classifiers it has relationships
 *     with that are not shown, placed beside it
 *
 * Their relationships with the classifiers shown are drawn (see ShowRelationshipsBehavior).
 */
export default function ShowClassifierMenuProvider(popupMenu, canvas, elementRegistry, elementFactory, create, modeling, selection, eventBus) {
  this._popupMenu = popupMenu;
  this._canvas = canvas;
  this._elementRegistry = elementRegistry;
  this._elementFactory = elementFactory;
  this._create = create;
  this._modeling = modeling;
  this._selection = selection;
  this._eventBus = eventBus;

  popupMenu.registerProvider(SHOW_MENU_ID, this);
}

ShowClassifierMenuProvider.$inject = [
  'popupMenu',
  'canvas',
  'elementRegistry',
  'elementFactory',
  'create',
  'modeling',
  'selection',
  'eventBus'
];

/**
 * @param {Element} target the root element, or a classifier
 *
 * @return {ModdleElement[]} the classifiers to offer, not shown in the diagram
 */
ShowClassifierMenuProvider.prototype.getClassifiers = function(target) {
  const shown = new Set(this._elementRegistry.filter(e => isClassifier(e) && e.parent).map(e => e.businessObject));

  const candidates = isClassifier(target)
    ? getRelationships(target.businessObject).flatMap(({ source, target }) => [ source, target ])
    : getModelClassifiers(getModel(target.businessObject));

  return [ ...new Set(candidates) ].filter(classifier => !shown.has(classifier));
};

/**
 * @param {Element} target the root element, or a classifier
 * @param {Point} position in client coordinates
 */
ShowClassifierMenuProvider.prototype.open = function(target, position) {
  this._popupMenu.open(target, SHOW_MENU_ID, position, {
    title: isClassifier(target) ? 'Show related classifier' : 'Show classifier',
    width: 300,
    search: true
  });
};

ShowClassifierMenuProvider.prototype.getPopupMenuEntries = function(target) {
  const entries = {};

  const classifiers = this.getClassifiers(target).sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  for (const classifier of classifiers) {
    entries[`show-${ classifier.id }`] = {
      label: classifier.name || classifier.id,
      imageUrl: getIcon(classifier),
      action: event => isClassifier(target) ? this._placeBeside(target, classifier) : this._place(event, classifier)
    };
  }

  return entries;
};

ShowClassifierMenuProvider.prototype._createShape = function(classifier) {
  return this._elementFactory.createShape({ type: classifier.$type, businessObject: classifier });
};

/**
 * Place a classifier with the mouse, as when creating one from the palette.
 */
ShowClassifierMenuProvider.prototype._place = function(event, classifier) {
  this._create.start(event, this._createShape(classifier));
};

/**
 * Place a classifier beside another, where classifiers are appended (see UmlAutoPlace).
 */
ShowClassifierMenuProvider.prototype._placeBeside = function(source, classifier) {
  const shape = this._createShape(classifier);

  const position = this._eventBus.fire('autoPlace', { source, shape });

  this._modeling.createShape(shape, position, source.parent);

  this._selection.select(shape);
};


function getIcon(classifier) {
  if (is(classifier, 'uml:Interface')) {
    return ICONS.interface;
  }

  if (is(classifier, 'uml:Enumeration')) {
    return ICONS.enumeration;
  }

  return ICONS.class;
}
