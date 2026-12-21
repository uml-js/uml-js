import inherits from 'inherits-browser';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import PositionTracker from '../../core/util/PositionTracker.js';

import { is, isComment, isLabel } from '../../core/util/ModelUtil.js';

import { getPackage } from '../util/ElementUtil.js';

import { getDiagrams, isShownElsewhere } from '../util/ShapeUtil.js';


/**
 * Keeps the UML model in sync with class diagrams:
 *
 *   * new classifiers are packaged in the diagram's package
 *   * new associations are packaged in the diagram's package, owning their two
 *     ends, typed by the source and the target classifier
 *   * generalizations are owned by the specific classifier
 *   * interface realizations are owned by the implementing class
 *   * new dependencies are packaged in the diagram's package
 *
 * Diagrams are views of the model: classifiers and relationships already in the
 * model stay where they are when shown in another diagram, and removing them from
 * a diagram keeps them in the model as long as another diagram shows them. Shown
 * nowhere else, they are deleted, relationships removed along with a classifier box
 * only once the classifier is (see DeleteClassifierBehavior).
 *
 * Like UmlUpdater, all updates are derived from the current diagram state
 * and therefore apply to executing and reverting commands alike; whether a model
 * element stays in the model is decided once, when it is first removed.
 */
export default function ClassUpdater(eventBus, umlFactory, canvas, injector) {

  CommandInterceptor.call(this, eventBus);

  this._umlFactory = umlFactory;
  this._canvas = canvas;
  this._positions = new PositionTracker();

  // the manager of all diagrams (see lib/uml.js), missing in a viewer of a single diagram
  this._umlManager = injector.get('umlManager', false);

  // the owners model elements were removed from, to add them back to
  this._formerOwners = new WeakMap();

  const self = this;

  function updateShape(event) {
    const context = event.context;
    const shape = context.shape;

    // notes are handled by the CommentUpdater
    if (isComment(shape) || isLabel(shape)) {
      return;
    }

    if (!shape.parent && context.kept === undefined) {
      context.kept = self._isShownElsewhere(shape);
    }

    self.updateShape(shape, context.kept);
  }

  function updateConnection(event) {
    const context = event.context;
    const connection = context.connection;

    if (isComment(connection)) {
      return;
    }

    // relationships removed along with a classifier box stay, unless the classifier goes (see DeleteClassifierBehavior)
    if (!connection.parent && context.kept === undefined) {
      context.kept = !!(context.hints && context.hints.nested) || self._isShownElsewhere(connection);
    }

    self.updateConnection(connection, !!context.kept);
  }

  const SHAPE_COMMANDS = [ 'shape.create', 'shape.delete' ];
  const CONNECTION_COMMANDS = [ 'connection.create', 'connection.delete', 'connection.reconnect' ];

  this.executed(SHAPE_COMMANDS, updateShape);
  this.reverted(SHAPE_COMMANDS, updateShape);

  this.executed(CONNECTION_COMMANDS, updateConnection);
  this.reverted(CONNECTION_COMMANDS, updateConnection);
}

inherits(ClassUpdater, CommandInterceptor);

ClassUpdater.$inject = [
  'eventBus',
  'umlFactory',
  'canvas',
  'injector'
];

ClassUpdater.prototype._getPackage = function() {
  return getPackage(this._canvas.getRootElement().businessObject);
};

/**
 * @param {Element} element a shape or connection removed from the diagram
 *
 * @return {boolean} whether another diagram element, in any diagram, shows its model element
 */
ClassUpdater.prototype._isShownElsewhere = function(element) {
  return isShownElsewhere(getDiagrams(this._umlManager, this._canvas), element.businessObject, element.di);
};

/**
 * The package for model elements packaged when shown: the one they were in, else the diagram's.
 */
ClassUpdater.prototype._getOwner = function(bo) {
  return bo.$parent || this._formerOwners.get(bo) || this._getPackage();
};

/**
 * @param {Shape} shape
 * @param {boolean} [kept] whether a classifier removed from the diagram stays in the model
 */
ClassUpdater.prototype.updateShape = function(shape, kept) {
  const bo = shape.businessObject;

  if (shape.parent) {
    return this._setOwner(bo, this._getOwner(bo), 'packagedElement');
  }

  if (!kept) {
    this._setOwner(bo, null, 'packagedElement');
  }
};

/**
 * @param {Connection} connection
 * @param {boolean} [kept] whether a relationship removed from the diagram stays in the model
 */
ClassUpdater.prototype.updateConnection = function(connection, kept) {
  const bo = connection.businessObject;

  const source = connection.source && connection.source.businessObject;
  const target = connection.target && connection.target.businessObject;

  const attached = !!(connection.parent && source && target);

  if (!attached && kept) {
    return;
  }

  if (is(bo, 'uml:Association')) {
    this._updateEnds(bo, source, target);

    return this._setOwner(bo, attached ? this._getOwner(bo) : null, 'packagedElement');
  }

  if (is(bo, 'uml:Generalization')) {
    bo.set('general', target);

    return this._setOwner(bo, attached ? source : null, 'generalization');
  }

  if (is(bo, 'uml:InterfaceRealization')) {
    bo.set('contract', target);
    bo.set('client', source ? [ source ] : []);
    bo.set('supplier', target ? [ target ] : []);

    return this._setOwner(bo, attached ? source : null, 'interfaceRealization');
  }

  if (is(bo, 'uml:Dependency')) {
    bo.set('client', source ? [ source ] : []);
    bo.set('supplier', target ? [ target ] : []);

    return this._setOwner(bo, attached ? this._getOwner(bo) : null, 'packagedElement');
  }
};

/**
 * Associations own their two ends, the first typed by the source,
 * the second by the target classifier.
 */
ClassUpdater.prototype._updateEnds = function(association, source, target) {
  const ends = association.get('ownedEnd');

  while (ends.length < 2) {
    const end = this._umlFactory.create('uml:Property');

    end.$parent = association;
    end.set('association', association);
    ends.push(end);
  }

  if (!association.get('memberEnd').length) {
    association.set('memberEnd', [ ends[0], ends[1] ]);
  }

  const [ sourceEnd, targetEnd ] = association.get('memberEnd');

  sourceEnd.set('type', source);
  targetEnd.set('type', target);
};

/**
 * Move a model element to the given owner's collection.
 *
 * @param {ModdleElement} bo
 * @param {ModdleElement|null} owner
 * @param {string} [property]
 */
ClassUpdater.prototype._setOwner = function(bo, owner, property) {
  const oldOwner = bo.$parent;

  if (oldOwner === owner && (!owner || owner.get(property).includes(bo))) {
    return;
  }

  if (oldOwner) {
    this._formerOwners.set(bo, oldOwner);

    [ 'packagedElement', 'generalization', 'interfaceRealization' ]
      .filter(name => oldOwner.$descriptor.propertiesByName[name])
      .forEach(name => this._positions.remove(oldOwner.get(name), bo));
  }

  if (owner) {
    this._positions.add(owner.get(property), bo);
  }

  bo.$parent = owner;
};
