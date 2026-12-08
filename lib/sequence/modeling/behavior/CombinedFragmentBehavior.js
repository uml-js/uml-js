import inherits from 'inherits-browser';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import {
  getOperands,
  isCombinedFragment
} from '../../util/ElementUtil.js';


/**
 * Frames are drawn on the interaction, and a new frame gets its first operand.
 * How operands divide their frame is kept by SequenceLayout.
 */
export default function CombinedFragmentBehavior(eventBus, modeling, elementFactory, canvas) {

  CommandInterceptor.call(this, eventBus);

  // frames are drawn on the interaction, also when dropped onto lifelines or other frames
  eventBus.on([ 'create.end', 'shape.move.end' ], HIGH_PRIORITY, function(event) {
    const context = event.context;

    if (isCombinedFragment(context.shape) && context.target) {
      context.target = canvas.getRootElement();
    }
  });

  // before ordering (see UmlOrderingProvider), which depends on the parent
  this.preExecute('shape.create', HIGH_PRIORITY, function(event) {
    const context = event.context;

    if (isCombinedFragment(context.shape) && context.parent && context.parent.parent) {
      context.parent = canvas.getRootElement();
    }
  });

  this.postExecuted('shape.create', function(event) {
    const shape = event.context.shape;

    if (isCombinedFragment(shape) && !getOperands(shape).length) {
      modeling.createShape(elementFactory.createShape({ type: 'uml:InteractionOperand' }), {
        x: shape.x,
        y: shape.y,
        width: shape.width,
        height: shape.height
      }, shape);
    }
  });
}

inherits(CombinedFragmentBehavior, CommandInterceptor);

CombinedFragmentBehavior.$inject = [
  'eventBus',
  'modeling',
  'elementFactory',
  'canvas'
];

const HIGH_PRIORITY = 1500;
