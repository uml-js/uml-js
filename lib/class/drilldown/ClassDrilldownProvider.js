import { isCollapsed } from '../util/CompartmentUtil.js';

import { getDetailView } from '../util/ShapeUtil.js';

// before the manager of all diagrams opens the target
const HIGH_PRIORITY = 1500;


/**
 * Collapsed classifier boxes open the detail diagram of their classifier, which shows
 * what diagrams showing it collapsed leave out; boxes showing their members do not.
 *
 * Without a detail diagram, the first drill-down creates it (see CreateDetailDiagramHandler),
 * as a command of the diagram drilled down from. Viewers, which cannot create it, show the
 * button only on classifiers with a detail diagram.
 */
export default function ClassDrilldownProvider(drilldownOverlays, canvas, elementRegistry, eventBus, injector) {
  this._canvas = canvas;

  // the manager of all diagrams (see lib/uml.js), knowing the detail diagrams
  const manager = this._umlManager = injector.get('umlManager', false);

  // creating detail diagrams, missing in a viewer
  this._modeling = injector.get('modeling', false);

  drilldownOverlays.registerProvider(this);

  if (!manager) {
    return;
  }

  eventBus.on('drilldown.open', HIGH_PRIORITY, event => {
    const { element } = event;

    if (event.target !== element.businessObject || !isCollapsed(element)) {
      return;
    }

    this._modeling.createDetailDiagram(element);

    event.target = getDetailView(manager, element.businessObject);
  });

  // detail diagrams are added and deleted in any diagram
  const refresh = () => drilldownOverlays.refresh(elementRegistry.filter(isCollapsed));

  manager.on('views.changed', refresh);

  eventBus.on('diagram.destroy', () => manager.off('views.changed', refresh));
}

ClassDrilldownProvider.$inject = [ 'drilldownOverlays', 'canvas', 'elementRegistry', 'eventBus', 'injector' ];

/**
 * @return {Object|ModdleElement|null} the view of the detail diagram, else the classifier,
 * whose detail diagram is created when drilling down
 */
ClassDrilldownProvider.prototype.getDrilldownTarget = function(element) {
  const manager = this._umlManager;

  if (!manager || !isCollapsed(element)) {
    return null;
  }

  const bo = element.businessObject;

  // not the diagram shown, e.g. the detail diagram of the classifier
  if (bo === this._canvas.getRootElement().businessObject) {
    return null;
  }

  const view = getDetailView(manager, bo);

  if (view) {
    return view;
  }

  return this._modeling ? bo : null;
};
