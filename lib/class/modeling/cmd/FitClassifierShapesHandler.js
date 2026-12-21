import { getContentWidth, getShapeHeight } from '../../util/CompartmentUtil.js';

import { getDiagram } from '../../util/ShapeUtil.js';


/**
 * Fits the boxes of a classifier to its members after they changed, in all class
 * diagrams: collapsed boxes to its name, the others to all members, each on one line.
 *
 * Boxes in the diagram shown are resized, so that their connections follow. Those of
 * other diagrams change their bounds only, which their viewers, if any, show once shown.
 */
export default function FitClassifierShapesHandler(canvas, elementRegistry, modeling, umlFactory, textRenderer, injector) {
  this._canvas = canvas;
  this._elementRegistry = elementRegistry;
  this._modeling = modeling;
  this._umlFactory = umlFactory;
  this._textRenderer = textRenderer;

  // the manager of all diagrams (see lib/uml.js), missing in a viewer of a single diagram
  this._umlManager = injector.get('umlManager', false);
}

FitClassifierShapesHandler.$inject = [ 'canvas', 'elementRegistry', 'modeling', 'umlFactory', 'textRenderer', 'injector' ];

FitClassifierShapesHandler.prototype.execute = function(context) {
  const { classifier, collapsed } = context;

  const shown = this._canvas.getRootElement().di;

  context.changes = [];

  for (const [ di, isCollapsed ] of collapsed) {
    const diagram = getDiagram(di);

    if (diagram === shown) {
      continue;
    }

    const bounds = this._getBounds(classifier, di.bounds, isCollapsed);

    if (bounds.width === di.bounds.width && bounds.height === di.bounds.height) {
      continue;
    }

    const element = this._getElement(diagram, di);

    context.changes.push({ di, element, oldBounds: di.bounds, newBounds: this._umlFactory.createBounds(bounds) });
  }

  for (const { di, element, newBounds } of context.changes) {
    setDiBounds(di, element, newBounds);
  }

  return [];
};

FitClassifierShapesHandler.prototype.revert = function(context) {
  for (const { di, element, oldBounds } of context.changes) {
    setDiBounds(di, element, oldBounds);
  }

  return [];
};

FitClassifierShapesHandler.prototype.postExecute = function(context) {
  const { classifier, collapsed } = context;

  const shown = this._canvas.getRootElement().di;

  for (const [ di, isCollapsed ] of collapsed) {
    if (getDiagram(di) !== shown) {
      continue;
    }

    const element = this._elementRegistry.find(e => e.di === di);

    if (!element) {
      continue;
    }

    const bounds = this._getBounds(classifier, element, isCollapsed);

    if (bounds.width !== element.width || bounds.height !== element.height) {
      this._modeling.resizeShape(element, bounds);
    }
  }
};

FitClassifierShapesHandler.prototype._getBounds = function(classifier, { x, y, width }, isCollapsed) {
  return {
    x,
    y,
    width: Math.max(width, getContentWidth(classifier, this._textRenderer, isCollapsed)),
    height: getShapeHeight(classifier, isCollapsed)
  };
};

/**
 * @return {Shape|undefined} the shape of a diagram element in the viewer of another diagram, if shown before
 */
FitClassifierShapesHandler.prototype._getElement = function(diagram, di) {
  const manager = this._umlManager;

  const view = manager && manager.getViews().find(view => view.element === diagram);
  const viewer = view && manager.getViewer(view);

  return viewer ? viewer.get('elementRegistry').find(e => e.di === di) : undefined;
};


function setDiBounds(di, element, bounds) {
  di.set('bounds', bounds);
  bounds.$parent = di;

  if (element) {
    element.width = bounds.width;
    element.height = bounds.height;
  }
}
