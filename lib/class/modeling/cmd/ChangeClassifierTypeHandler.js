import { is } from '../../../core/util/ModelUtil.js';

import { replaceReferences, revertReferences } from '../../../core/util/ReferenceUtil.js';

import { getClassDiagrams, getCollapsedStates } from '../../util/ShapeUtil.js';


/**
 * Changes the type of a classifier in place, e.g. a class to an interface:
 * a new model element of the given type takes the old one's ID, name,
 * members, relationships, place in the package and diagram element.
 * All references to the old model element (e.g. attribute types) are
 * moved to the new one.
 *
 * Enumeration literals and attributes are converted into each other,
 * operations of enumerations are dropped.
 *
 * Other class diagrams showing the classifier, e.g. its detail diagram, show the
 * new model element, too, with their boxes kept collapsed or expanded.
 */
export default function ChangeClassifierTypeHandler(umlFactory, modeling, canvas, injector) {
  this._umlFactory = umlFactory;
  this._modeling = modeling;
  this._canvas = canvas;

  // the manager of all diagrams (see lib/uml.js), missing in a viewer of a single diagram
  this._umlManager = injector.get('umlManager', false);
}

ChangeClassifierTypeHandler.$inject = [ 'umlFactory', 'modeling', 'canvas', 'injector' ];

// whether boxes are collapsed follows from their height, which depends on the type, e.g. of interfaces
ChangeClassifierTypeHandler.prototype.preExecute = function(context) {
  context.diagrams = getClassDiagrams(this._umlManager, this._canvas);
  context.collapsed = getCollapsedStates(context.diagrams, context.element.businessObject);
};

ChangeClassifierTypeHandler.prototype.execute = function(context) {
  const { element, type } = context;

  const oldClassifier = context.oldClassifier = element.businessObject;

  // create once, so re-doing re-uses the same model element
  if (!context.newClassifier) {
    context.newClassifier = this._createClassifier(oldClassifier, type);
  }

  return this._swap(context, oldClassifier, context.newClassifier);
};

ChangeClassifierTypeHandler.prototype.revert = function(context) {
  revertReferences(context.references);

  return this._swap(context, context.newClassifier, context.oldClassifier, false);
};

// all members shown, each on one line, or the name of collapsed boxes
ChangeClassifierTypeHandler.prototype.postExecute = function(context) {
  this._modeling.fitClassifierShapes(context.element.businessObject, context.collapsed);
};

ChangeClassifierTypeHandler.prototype._createClassifier = function(old, type) {
  const umlFactory = this._umlFactory;

  const classifier = umlFactory.create(type, { id: old.id });

  for (const name of [ 'name', 'visibility', 'isAbstract' ]) {
    if (old.get(name) !== undefined && classifier.$descriptor.propertiesByName[name]) {
      classifier.set(name, old.get(name));
    }
  }

  classifier.set('generalization', [ ...old.get('generalization') ]);

  if (is(old, 'uml:Class') && is(classifier, 'uml:Class')) {
    classifier.set('interfaceRealization', [ ...old.get('interfaceRealization') ]);
  }

  if (is(classifier, 'uml:Enumeration')) {
    const names = is(old, 'uml:Enumeration')
      ? old.get('ownedLiteral').map(literal => literal.name)
      : old.get('ownedAttribute').filter(attribute => !attribute.association).map(attribute => attribute.name);

    classifier.set('ownedLiteral', names.map(name => umlFactory.create('uml:EnumerationLiteral', { name })));
  } else if (is(old, 'uml:Enumeration')) {
    classifier.set('ownedAttribute', old.get('ownedLiteral').map(literal => umlFactory.create('uml:Property', { name: literal.name })));
  } else {
    classifier.set('ownedAttribute', [ ...old.get('ownedAttribute') ]);
    classifier.set('ownedOperation', [ ...old.get('ownedOperation') ]);
  }

  for (const name of [ 'generalization', 'interfaceRealization', 'ownedAttribute', 'ownedOperation', 'ownedLiteral' ]) {
    if (classifier.$descriptor.propertiesByName[name]) {
      classifier.get(name).forEach(child => {
        child.$parent = classifier;
      });
    }
  }

  return classifier;
};

ChangeClassifierTypeHandler.prototype._swap = function(context, from, to, replace = true) {
  const { element } = context;

  const owner = from.$parent;

  if (owner) {
    const elements = owner.get('packagedElement');

    elements.splice(elements.indexOf(from), 1, to);

    if (replace) {
      context.references = [ getModel(owner), ...context.diagrams ].flatMap(root => replaceReferences(root, from, to));
    }
  }

  to.$parent = owner;
  from.$parent = null;

  // members are shared between both, e.g. generalizations
  for (const name of [ 'generalization', 'interfaceRealization', 'ownedAttribute', 'ownedOperation' ]) {
    if (to.$descriptor.propertiesByName[name]) {
      to.get(name).forEach(child => {
        child.$parent = to;
      });
    }
  }

  element.businessObject = to;
  element.type = to.$type;
  element.di.set('modelElement', [ to ]);

  this._swapInOtherViewers(from, to);

  return [ element, ...element.incoming, ...element.outgoing ];
};

/**
 * Elements of other diagrams shown before, e.g. the root of a detail diagram, show the new model element.
 */
ChangeClassifierTypeHandler.prototype._swapInOtherViewers = function(from, to) {
  const manager = this._umlManager;

  if (!manager) {
    return;
  }

  for (const view of manager.getViews()) {
    const viewer = manager.getViewer(view);

    if (!viewer || view.element === this._canvas.getRootElement().di) {
      continue;
    }

    viewer.get('elementRegistry').forEach(element => {
      if (element.businessObject === from) {
        element.businessObject = to;
        element.type = to.$type;
      }
    });
  }
};


function getModel(element) {
  while (element.$parent) {
    element = element.$parent;
  }

  return element;
}
