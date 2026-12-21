import inherits from 'inherits-browser';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import { getPackage, isClassifier } from '../../util/ElementUtil.js';


/**
 * Classifiers removed from the model, as no diagram shows them any more (see
 * ClassUpdater), take their relationships along; references to them, e.g.
 * attribute types, are kept as primitive types of the same name.
 */
export default function DeleteClassifierBehavior(eventBus, commandStack, canvas) {

  CommandInterceptor.call(this, eventBus);

  this.postExecuted('shape.delete', function(event) {
    const shape = event.context.shape;

    if (!isClassifier(shape) || shape.businessObject.$parent) {
      return;
    }

    commandStack.execute('classifier.removeRelationships', {
      classifier: shape.businessObject
    });

    commandStack.execute('type.unreference', {
      classifier: shape.businessObject,
      pkg: getPackage(canvas.getRootElement().businessObject)
    });
  });
}

inherits(DeleteClassifierBehavior, CommandInterceptor);

DeleteClassifierBehavior.$inject = [
  'eventBus',
  'commandStack',
  'canvas'
];
