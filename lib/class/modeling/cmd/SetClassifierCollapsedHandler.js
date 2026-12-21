import { getContentWidth, getShapeHeight } from '../../util/CompartmentUtil.js';

import { getBounds, makeSpace } from '../../../core/util/ContentMoveUtil.js';


/**
 * Collapses a classifier box to its name, suppressing its compartments of members
 * (UML 2.5.1, 9.2.4), or expands it to show all members again. Only the box in the
 * diagram shown changes, the model does not: other diagrams show the classifier as
 * they did. Expanding makes space below and beside the box, as for expanding states.
 *
 * Whether a box is collapsed follows from its height (see CompartmentUtil#isCollapsedHeight).
 */
export default function SetClassifierCollapsedHandler(modeling, textRenderer, injector) {
  this._modeling = modeling;
  this._textRenderer = textRenderer;
  this._injector = injector;
}

SetClassifierCollapsedHandler.$inject = [ 'modeling', 'textRenderer', 'injector' ];

SetClassifierCollapsedHandler.prototype.preExecute = function(context) {
  const { element, collapsed } = context;

  const bo = element.businessObject;

  context.oldBounds = getBounds(element);

  this._modeling.resizeShape(element, {
    x: element.x,
    y: element.y,
    width: Math.max(element.width, getContentWidth(bo, this._textRenderer, collapsed)),
    height: getShapeHeight(bo, collapsed)
  });
};

SetClassifierCollapsedHandler.prototype.execute = function() {};

SetClassifierCollapsedHandler.prototype.revert = function() {};

SetClassifierCollapsedHandler.prototype.postExecute = function(context) {
  if (!context.collapsed) {
    makeSpace(context.element, context.oldBounds, this._injector);
  }
};
