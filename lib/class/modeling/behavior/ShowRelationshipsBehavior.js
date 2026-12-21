import inherits from 'inherits-browser';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import { is } from '../../../core/util/ModelUtil.js';

import { isClassifier } from '../../util/ElementUtil.js';

import { getEndData } from '../../util/CompartmentUtil.js';

import { getEndLabelBounds } from '../../util/EndLabelUtil.js';

import { formatEnd } from '../../util/MemberUtil.js';

import { getQualifierExtent } from '../../util/QualifierUtil.js';

import { getRelationships } from '../../util/ShapeUtil.js';


/**
 * Classifiers of the model shown in a diagram, e.g. one placed from another diagram,
 * show their relationships with the classifiers shown already, as lines with the
 * names and multiplicities of association ends.
 */
export default function ShowRelationshipsBehavior(eventBus, modeling, elementRegistry, canvas, umlFactory, textRenderer) {

  CommandInterceptor.call(this, eventBus);

  this._modeling = modeling;
  this._elementRegistry = elementRegistry;
  this._canvas = canvas;
  this._umlFactory = umlFactory;
  this._textRenderer = textRenderer;

  // new classifiers, e.g. pasted copies, have no relationships yet
  this.preExecute('shape.create', function({ context }) {
    context.existing = isClassifier(context.shape) && !!context.shape.businessObject.$parent;
  });

  this.postExecuted('shape.create', ({ context }) => {
    if (context.existing) {
      this.showRelationships(context.shape);
    }
  });
}

inherits(ShowRelationshipsBehavior, CommandInterceptor);

ShowRelationshipsBehavior.$inject = [
  'eventBus',
  'modeling',
  'elementRegistry',
  'canvas',
  'umlFactory',
  'textRenderer'
];

/**
 * Draw the relationships of a classifier with the classifiers shown, unless drawn already.
 *
 * @param {Shape} shape
 */
ShowRelationshipsBehavior.prototype.showRelationships = function(shape) {
  const bo = shape.businessObject;

  const registry = this._elementRegistry;

  const getShape = classifier => classifier === bo ? shape : registry.find(e => isClassifier(e) && e.parent && e.businessObject === classifier);

  for (const { relationship, source, target } of getRelationships(bo)) {
    if (registry.find(e => e.waypoints && e.businessObject === relationship)) {
      continue;
    }

    const sourceShape = getShape(source), targetShape = getShape(target);

    if (!sourceShape || !targetShape) {
      continue;
    }

    const connection = this._modeling.createConnection(sourceShape, targetShape, {
      type: relationship.$type,
      businessObject: relationship
    }, this._canvas.getRootElement());

    if (is(relationship, 'uml:Association')) {
      this._showEndLabels(connection);
    }
  }
};

ShowRelationshipsBehavior.prototype._showEndLabels = function(connection) {
  connection.businessObject.get('memberEnd').forEach((end, index) => {
    const text = formatEnd(getEndData(end));

    if (!text) {
      return;
    }

    const size = this._textRenderer.getExternalLabelBounds({ x: 0, y: 0, width: 0, height: 0 }, text);
    const extent = getQualifierExtent(end, connection.waypoints, index, this._textRenderer);
    const bounds = getEndLabelBounds(connection.waypoints, index, size, extent);

    this._modeling.createLabel(connection, {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2
    }, {
      id: this._elementRegistry.get(end.id + '_label') ? undefined : end.id + '_label',
      type: end.$type,
      businessObject: end,
      di: this._umlFactory.createDiLabel(end),
      width: bounds.width,
      height: bounds.height
    });
  });
};
