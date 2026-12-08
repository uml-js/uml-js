import { isSnapped, setSnapped } from 'diagram-js/lib/features/snapping/SnapUtil.js';

import {
  getLifelineX,
  isExecution,
  isLifeline
} from '../../util/ElementUtil.js';

const HIGH_PRIORITY = 1500;


/**
 * Snaps activation bars to the dashed line of the lifeline they are created or
 * moved on; dropped on another bar, they go to its lifeline. Where they end up
 * is kept by SequenceLayout.
 */
export default function ExecutionBehavior(eventBus) {

  eventBus.on([
    'create.move',
    'create.end',
    'shape.move.move',
    'shape.move.end'
  ], HIGH_PRIORITY, function(event) {
    const context = event.context;
    const shape = context.shape;

    const lifeline = getHoveredLifeline(event.hover);

    if (!isExecution(shape) || !lifeline || (context.shapes && context.shapes.length !== 1) || isSnapped(event, 'x')) {
      return;
    }

    setSnapped(event, 'x', getLifelineX(lifeline));
  });

  // dropped on another bar, an activation bar goes to its lifeline
  eventBus.on([ 'create.end', 'shape.move.end' ], HIGH_PRIORITY, function(event) {
    const context = event.context;

    if (isExecution(context.shape) && isExecution(context.target)) {
      context.target = context.target.parent;
    }
  });
}

ExecutionBehavior.$inject = [
  'eventBus'
];


function getHoveredLifeline(hover) {
  if (isExecution(hover)) {
    return hover.parent;
  }

  return isLifeline(hover) ? hover : null;
}
