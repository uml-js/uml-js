import inherits from 'inherits-browser';

import CommandInterceptor from 'diagram-js/lib/command/CommandInterceptor.js';

import {
  EXECUTION_SIZE,
  MESSAGE_MARGIN,
  MIN_OPERAND_HEIGHT,
  getLifeline,
  getLifelineX,
  getOperands,
  isCombinedFragment,
  isExecution,
  isLifeline,
  isMessage,
  isMessageEnd
} from '../util/ElementUtil.js';

const VERY_HIGH_PRIORITY = 10000;
const VERY_LOW_PRIORITY = 100;


/**
 * Keeps the geometry of sequence diagrams consistent:
 *
 *   * the operands of a frame divide it, top to bottom, at its width
 *   * activation bars are on the dashed line of their lifeline, at their width
 *   * messages are laid out at their height (see MessageLayouter)
 *   * lifelines are long enough for their activation bars and messages
 *
 * Commands change what the user changed. Once a command is done, with all
 * commands it executed, the rest is derived from that, in one pass, as part of
 * the command. Deriving it after every nested command would move dependents
 * twice where commands move them themselves, such as moving several elements
 * or making space.
 *
 * Where the operands of a frame disagree with each other or with the frame,
 * the edge changed by the command wins: dragging the edge between operands
 * moves it, dragging an outer edge of an operand resizes the frame, and
 * resizing the frame resizes its first or last operand. A removed operand
 * leaves its space to the one above, or below.
 */
export default function SequenceLayout(eventBus, modeling, layouter, elementRegistry) {

  CommandInterceptor.call(this, eventBus);

  // depth of the commands executing
  let depth = 0;

  // shapes changed by the executing command: their bounds before, null if created;
  // recorded from the command-specific events, which come before the generic ones
  let changed = new Map();

  this.preExecute(VERY_HIGH_PRIORITY, function() {
    depth++;
  });

  this.preExecute([ 'shape.move', 'shape.resize' ], VERY_HIGH_PRIORITY, function(event) {
    const shape = event.context.shape;

    if (!changed.has(shape)) {
      changed.set(shape, { x: shape.x, y: shape.y, width: shape.width, height: shape.height });
    }
  });

  this.preExecute('shape.create', VERY_HIGH_PRIORITY, function(event) {
    changed.set(event.context.shape, null);
  });

  // messages are laid out below, rather than moved with resized lifelines and bars
  this.preExecute('shape.resize', function(event) {
    const context = event.context;

    if (isMessageEnd(context.shape)) {
      context.hints = { ...context.hints, layout: false };
    }
  });

  this.postExecuted(VERY_LOW_PRIORITY, function() {
    if (depth === 1) {
      layout();
    }

    if (!--depth) {
      changed = new Map();
    }
  });

  function layout() {
    const elements = elementRegistry.filter(element => element.parent);

    elements.filter(isCombinedFragment).forEach(stackOperands);

    elements.filter(isExecution).forEach(center);

    const messages = elements.filter(isMessage);

    messages.forEach(layoutMessage);

    elements.filter(isLifeline).forEach(lifeline => fit(lifeline, messages));
  }

  function stackOperands(frame) {
    const operands = getOperands(frame);

    if (!operands.length) {
      return;
    }

    const last = operands.length - 1;

    const left = edge([ frame, LEFT ], ...operands.map(operand => [ operand, LEFT ]));
    const right = edge([ frame, RIGHT ], ...operands.map(operand => [ operand, RIGHT ]));

    // top, between the operands and bottom, as changed
    const edges = [
      edge([ frame, TOP ], [ operands[0], TOP ]),
      ...operands.slice(1).map((operand, index) => edge([ operand, TOP ], [ operands[index], BOTTOM ])),
      edge([ frame, BOTTOM ], [ operands[last], BOTTOM ])
    ];

    // operands keep their minimal height, an edge between them stops above the next
    for (let index = 1; index < edges.length; index++) {
      const min = edges[index - 1] + MIN_OPERAND_HEIGHT;
      const max = index < edges.length - 1 ? edges[index + 1] - MIN_OPERAND_HEIGHT : Infinity;

      edges[index] = Math.max(min, Math.min(edges[index], max));
    }

    setBounds(frame, { x: left, y: edges[0], width: right - left, height: edges[edges.length - 1] - edges[0] });

    operands.forEach((operand, index) => {
      setBounds(operand, { x: left, y: edges[index], width: right - left, height: edges[index + 1] - edges[index] });
    });
  }

  /**
   * @param {...Array} candidates [ shape, side ] that should share an edge
   *
   * @return {number} the edge of the first candidate the command changed, else of the first
   */
  function edge(...candidates) {
    const moved = candidates.find(([ shape, side ]) => {
      const old = changed.get(shape);

      return old === null || (old !== undefined && side(old) !== side(shape));
    });

    const [ shape, side ] = moved || candidates[0];

    return side(shape);
  }

  function center(execution) {
    setBounds(execution, {
      x: getLifelineX(execution.parent) - EXECUTION_SIZE.width / 2,
      y: execution.y,
      width: EXECUTION_SIZE.width,
      height: execution.height
    });
  }

  /**
   * Lay out a message at its height: of its middle segment, the one dragged,
   * or of both ends of a self message.
   */
  function layoutMessage(message) {
    const waypoints = message.waypoints;
    const self = getLifeline(message.source) === getLifeline(message.target);

    const hints = self
      ? { connectionStart: waypoints[0], connectionEnd: waypoints[waypoints.length - 1] }
      : { connectionStart: waypoints[Math.floor((waypoints.length - 1) / 2)] };

    const laidOut = layouter.layoutConnection(message, hints);

    const same = laidOut.length === waypoints.length &&
      laidOut.every((point, index) => point.x === waypoints[index].x && point.y === waypoints[index].y);

    if (!same) {
      modeling.layoutConnection(message, hints);
    }
  }

  function fit(lifeline, messages) {
    const ends = [
      ...lifeline.children.filter(isExecution).map(execution => execution.y + execution.height),
      ...messages.filter(message => getLifeline(message.source) === lifeline).map(message => message.waypoints[0].y),
      ...messages.filter(message => getLifeline(message.target) === lifeline).map(message => message.waypoints[message.waypoints.length - 1].y)
    ];

    const bottom = Math.max(...ends) + 2 * MESSAGE_MARGIN;

    if (lifeline.y + lifeline.height < bottom) {
      setBounds(lifeline, { x: lifeline.x, y: lifeline.y, width: lifeline.width, height: bottom - lifeline.y });
    }
  }

  function setBounds(shape, bounds) {
    if (shape.x !== bounds.x || shape.y !== bounds.y || shape.width !== bounds.width || shape.height !== bounds.height) {
      modeling.resizeShape(shape, bounds);
    }
  }
}

inherits(SequenceLayout, CommandInterceptor);

SequenceLayout.$inject = [
  'eventBus',
  'modeling',
  'layouter',
  'elementRegistry'
];

const TOP = bounds => bounds.y;
const BOTTOM = bounds => bounds.y + bounds.height;
const LEFT = bounds => bounds.x;
const RIGHT = bounds => bounds.x + bounds.width;
