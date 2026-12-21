/**
 * Changes the model element of the class diagram shown, e.g. of a detail diagram whose
 * classifier is removed from it to the package of the classifier, so that it is an
 * ordinary class diagram then (see DetailDiagramBehavior).
 */
export default function SetDiagramElementHandler(canvas, injector) {
  this._canvas = canvas;

  // the manager of all diagrams (see lib/uml.js), missing in a viewer of a single diagram
  this._umlManager = injector.get('umlManager', false);
}

SetDiagramElementHandler.$inject = [ 'canvas', 'injector' ];

SetDiagramElementHandler.prototype.execute = function(context) {
  const root = this._canvas.getRootElement();

  context.oldElement = root.businessObject;

  this._set(root, context.element);

  return [];
};

SetDiagramElementHandler.prototype.revert = function(context) {
  this._set(this._canvas.getRootElement(), context.oldElement);

  return [];
};

SetDiagramElementHandler.prototype._set = function(root, element) {
  root.businessObject = element;
  root.di.set('modelElement', [ element ]);

  // drill-down buttons of other diagrams follow, see ClassDrilldownProvider
  if (this._umlManager) {
    this._umlManager._emitViewsChanged();
  }
};
