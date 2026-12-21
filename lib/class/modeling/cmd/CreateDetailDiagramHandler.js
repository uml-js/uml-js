import { getContentHeight, getContentWidth, getNameHeight } from '../../util/CompartmentUtil.js';

import { DEFAULT_WIDTH, isClassifier } from '../../util/ElementUtil.js';

import { getModel, getModelRelationships, getRelationships } from '../../util/ShapeUtil.js';

// where the classifier is shown in its detail diagram, as in a new class diagram
const ORIGIN = { x: 100, y: 100 };

// between the classifiers lined up below
const ROW_GAP = 80;
const COLUMN_GAP = 40;


/**
 * Adds a detail diagram of a classifier: a class diagram of the classifier itself,
 * showing what other diagrams leave out, its members and the classifiers it has
 * relationships with, with those relationships. Collapsed boxes of the classifier
 * open it (see ClassDrilldownProvider). The model is not changed.
 *
 * Detail diagrams are class diagrams whose model element is the classifier; classifiers
 * and relationships added to them belong to the package of the classifier (see
 * ElementUtil#getPackage). Removing the classifier's box makes one an ordinary class
 * diagram of that package (see DetailDiagramBehavior).
 */
export default function CreateDetailDiagramHandler(umlFactory, textRenderer, elementRegistry, layouter, connectionDocking, injector) {
  this._umlFactory = umlFactory;
  this._textRenderer = textRenderer;
  this._elementRegistry = elementRegistry;
  this._layouter = layouter;
  this._connectionDocking = connectionDocking;

  // the manager of all diagrams (see lib/uml.js), missing in a viewer of a single diagram
  this._umlManager = injector.get('umlManager', false);
}

CreateDetailDiagramHandler.$inject = [ 'umlFactory', 'textRenderer', 'elementRegistry', 'layouter', 'connectionDocking', 'injector' ];

CreateDetailDiagramHandler.prototype.execute = function(context) {
  const { element } = context;

  const manager = this._umlManager;

  if (!manager) {
    throw new Error('creating detail diagrams requires the manager of all diagrams');
  }

  if (context.view) {
    manager._restoreView(context.view, context.removedView);
  } else {
    context.view = manager._addView(this._createDiagram(element));
  }

  manager._emitViewsChanged();

  // the drill-down button shows on the classifier
  return [ element ];
};

CreateDetailDiagramHandler.prototype.revert = function(context) {
  const { element } = context;

  const manager = this._umlManager;

  context.removedView = manager._removeView(context.view);
  manager._emitViewsChanged();

  return [ element ];
};

CreateDetailDiagramHandler.prototype._createDiagram = function(element) {
  const umlFactory = this._umlFactory;

  const bo = element.businessObject;

  const diagram = umlFactory.create('umldi:UMLClassDiagram', {
    name: bo.name || bo.id,
    modelElement: [ bo ]
  });

  const placed = this._place(element);

  const shapes = new Map();

  for (const [ classifier, bounds ] of placed) {
    const shape = umlFactory.create('umldi:UMLClassifierShape', {
      modelElement: [ classifier ],
      bounds: umlFactory.createBounds(bounds)
    });

    shape.bounds.$parent = shape;
    shape.$parent = diagram;

    diagram.get('ownedElement').push(shape);

    shapes.set(classifier, shape);
  }

  // the relationships between the classifiers shown
  for (const { relationship, source, target } of getModelRelationships(getModel(bo))) {
    if (!placed.has(source) || !placed.has(target)) {
      continue;
    }

    const edge = umlFactory.create('umldi:UMLEdge', {
      modelElement: [ relationship ],
      source: shapes.get(source),
      target: shapes.get(target)
    });

    const points = umlFactory.createPoints(this._layout(relationship, source, target, placed));

    points.forEach(point => point.$parent = edge);

    edge.set('waypoint', points);
    edge.$parent = diagram;

    diagram.get('ownedElement').push(edge);
  }

  return diagram;
};

/**
 * Where the classifier and the classifiers it has relationships with are shown: the
 * classifier expanded, the others collapsed, as their details are shown elsewhere.
 * Those shown in the diagram the detail diagram is created from keep their place
 * relative to the classifier, moved aside as far as it grows by expanding; the
 * others are lined up below.
 *
 * @param {Shape} element
 *
 * @return {Map<ModdleElement, Bounds>}
 */
CreateDetailDiagramHandler.prototype._place = function(element) {
  const textRenderer = this._textRenderer;

  const bo = element.businessObject;

  const bounds = {
    ...ORIGIN,
    width: Math.max(element.width, DEFAULT_WIDTH, getContentWidth(bo, textRenderer)),
    height: getContentHeight(bo)
  };

  const placed = new Map([ [ bo, bounds ] ]);

  const grow = { x: bounds.width - element.width, y: bounds.height - element.height };

  const related = [ ...new Set(getRelationships(bo).flatMap(({ source, target }) => [ source, target ])) ].filter(classifier => classifier !== bo);

  const getSize = classifier => ({
    width: Math.max(DEFAULT_WIDTH, getContentWidth(classifier, textRenderer, true)),
    height: getNameHeight(classifier)
  });

  const unplaced = [];

  for (const classifier of related) {
    const shape = this._elementRegistry.find(e => isClassifier(e) && e.parent && e.businessObject === classifier);

    if (!shape) {
      unplaced.push(classifier);

      continue;
    }

    placed.set(classifier, {
      x: ORIGIN.x + shape.x - element.x + (shape.x >= element.x + element.width ? grow.x : 0),
      y: ORIGIN.y + shape.y - element.y + (shape.y >= element.y + element.height ? grow.y : 0),
      width: Math.max(shape.width, getSize(classifier).width),
      height: getSize(classifier).height
    });
  }

  let y = Math.max(...[ ...placed.values() ].map(b => b.y + b.height)) + ROW_GAP;
  let x = ORIGIN.x;

  for (const classifier of unplaced) {
    const size = getSize(classifier);

    placed.set(classifier, { x, y, ...size });

    x += size.width + COLUMN_GAP;
  }

  return placed;
};

/**
 * @return {Point[]} the waypoints of a relationship, laid out as when drawn
 */
CreateDetailDiagramHandler.prototype._layout = function(relationship, source, target, placed) {
  const shape = classifier => ({ ...placed.get(classifier), type: classifier.$type, businessObject: classifier });

  const connection = {
    type: relationship.$type,
    businessObject: relationship,
    source: shape(source),
    target: source === target ? null : shape(target)
  };

  connection.target = connection.target || connection.source;

  try {
    connection.waypoints = this._layouter.layoutConnection(connection);

    return this._connectionDocking.getCroppedWaypoints(connection);
  } catch (error) {
    const mid = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

    return [ mid(connection.source), mid(connection.target) ];
  }
};
