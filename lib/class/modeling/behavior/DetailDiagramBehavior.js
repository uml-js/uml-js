import inherits from 'inherits-browser';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import { getPackage, isClassifier } from '../../util/ElementUtil.js';


/**
 * Removing the box of its classifier from a detail diagram makes it an ordinary class
 * diagram of the classifier's package, to be used for anything else. The classifier
 * stays in the model as long as another diagram shows it (see ClassUpdater); the next
 * drill-down into it creates a new detail diagram (see ClassDrilldownProvider).
 */
export default function DetailDiagramBehavior(eventBus, canvas, modeling) {

  CommandInterceptor.call(this, eventBus);

  // before the classifier may leave its package
  this.preExecute('shape.delete', function({ context }) {
    const shape = context.shape;

    const root = canvas.getRootElement();

    if (isClassifier(shape) && shape.businessObject === root.businessObject) {
      modeling.setDiagramElement(getPackage(shape.businessObject));
    }
  });
}

inherits(DetailDiagramBehavior, CommandInterceptor);

DetailDiagramBehavior.$inject = [
  'eventBus',
  'canvas',
  'modeling'
];
