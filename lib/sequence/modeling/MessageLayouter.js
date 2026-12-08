import {
  MESSAGE_MARGIN,
  SELF_MESSAGE_SIZE,
  getLifeline,
  getLifelineX,
  getMessageRange,
  getOperandHead,
  isExecution,
  isMessageEnd,
  isOperand
} from '../util/ElementUtil.js';

import { isComment } from '../../core/util/ModelUtil.js';

import { LABEL_DISTANCE } from '../../core/util/GeometryUtil.js';

import { layoutStraight } from '../../core/layout/UmlLayouter.js';


/**
 * Lays out messages as horizontal lines between the dashed lines of
 * lifelines, at the height they are drawn or were moved to. Where an
 * activation bar of a lifeline covers that height, the message ends at the
 * side of the bar facing the other end. Messages to the sending lifeline
 * itself loop to the right, their ends and the width of the loop placed freely.
 *
 * Messages are kept inside the operands they are drawn in, with their name,
 * below the operator tab and guard where they span them, so that neither is
 * drawn over the border, the tab or the guard.
 */
export default function MessageLayouter(elementRegistry, textRenderer) {
  this._elementRegistry = elementRegistry;
  this._textRenderer = textRenderer;
}

MessageLayouter.$inject = [
  'elementRegistry',
  'textRenderer'
];

/**
 * @param {Connection} connection a message
 * @param {number} y
 * @param {number} left
 * @param {number} right
 * @param {boolean} [nameAbove=true] whether the name is shown above the message,
 *   rather than beside it, as of self messages
 *
 * @return {number} the height, moved below the tops of the operands spanning
 *   from left to right that the message or its name would cover: their border,
 *   and the operator tab and guard drawn there where the message spans them
 */
MessageLayouter.prototype._belowOperandTops = function(connection, y, left, right, nameAbove = true) {
  const name = connection.businessObject && connection.businessObject.name;

  const clearance = name && nameAbove
    ? this._textRenderer.getExternalLabelBounds({ x: 0, y: 0, width: 0, height: 0 }, name).height + LABEL_DISTANCE
    : MESSAGE_MARGIN;

  const operands = this._elementRegistry.filter(element => {
    return isOperand(element) && element.parent && element.x <= left && right <= element.x + element.width;
  });

  const tops = operands.map(operand => {
    const head = getOperandHead(operand, this._textRenderer);
    const covered = head && left < head.x + head.width;

    return {
      top: operand.y,
      clear: operand.y + (covered ? head.height : 0) + clearance,
      bottom: operand.y + operand.height
    };
  });

  // nested operands may push a message below the top of another
  let moved = true;

  while (moved) {
    moved = false;

    for (const { top, clear, bottom } of tops) {
      if (top <= y && y < clear && clear < bottom) {
        y = clear;
        moved = true;
      }
    }
  }

  return y;
};

MessageLayouter.prototype.layoutConnection = function(connection, hints = {}) {

  // lines of notes are straight
  if (isComment(connection)) {
    return layoutStraight(connection, hints);
  }

  const source = hints.source || connection.source;
  const target = hints.target || connection.target;

  if (!isMessageEnd(source) || !isMessageEnd(target)) {
    return [ hints.connectionStart || getMid(source), hints.connectionEnd || getMid(target) ];
  }

  if (getLifeline(source) === getLifeline(target)) {
    const x = getLifelineX(source);

    return layoutSelfMessage(connection, hints, source, target, y => this._belowOperandTops(connection, y, x, x, false));
  }

  const sourceX = getLifelineX(source);
  const targetX = getLifelineX(target);

  const y = clampY(
    this._belowOperandTops(connection, getY(connection, hints, source), Math.min(sourceX, targetX), Math.max(sourceX, targetX)),
    source,
    target
  );

  return [
    { x: getEndX(source, y, targetX), y },
    { x: getEndX(target, y, sourceX), y }
  ];
};

/**
 * @param {Connection} message
 *
 * @return {Object} the hints laying out a message at its height: of its middle
 *   segment, the one dragged, or of both ends of a self message
 */
export function getHeightHints(message) {
  const waypoints = message.waypoints;

  if (getLifeline(message.source) === getLifeline(message.target)) {
    return {
      connectionStart: waypoints[0],
      connectionEnd: waypoints[waypoints.length - 1]
    };
  }

  return {
    connectionStart: waypoints[Math.floor((waypoints.length - 1) / 2)]
  };
}

/**
 * A loop to the right: sent at one height, received at another (not above),
 * as wide as it was or the default. The height it is sent at is kept below
 * guards by the given function.
 */
function layoutSelfMessage(connection, hints, source, target, belowGuards) {
  const waypoints = connection.waypoints || [];

  const sourceX = getLifelineX(source);
  const targetX = getLifelineX(target);

  const sourceRange = getMessageRange(source);
  const targetRange = getMessageRange(target);

  const sendY = clamp(belowGuards(getY(connection, hints, source)), sourceRange.min, sourceRange.max);

  const previousReceiveY = waypoints.length > 2 ? waypoints[waypoints.length - 1].y : sendY + SELF_MESSAGE_SIZE.height;
  const receiveY = clamp(
    hints.connectionEnd ? hints.connectionEnd.y : previousReceiveY,
    Math.max(targetRange.min, sendY + MIN_SELF_MESSAGE_HEIGHT),
    Math.max(targetRange.max, sendY + MIN_SELF_MESSAGE_HEIGHT)
  );

  // the width of the loop is measured from the dashed line, whether or not it starts at a bar
  const previousWidth = waypoints.length > 2 ? waypoints[1].x - Math.max(sourceX, targetX) : SELF_MESSAGE_SIZE.width;

  const sendX = getEndX(source, sendY, Infinity);
  const receiveX = getEndX(target, receiveY, Infinity);

  const loopX = Math.max(
    Math.max(sourceX, targetX) + Math.max(previousWidth, MIN_SELF_MESSAGE_WIDTH),
    Math.max(sendX, receiveX) + MIN_SELF_MESSAGE_WIDTH
  );

  return [
    { x: sendX, y: sendY },
    { x: loopX, y: sendY },
    { x: loopX, y: receiveY },
    { x: receiveX, y: receiveY }
  ];
}

/**
 * Where a message ends at a lifeline or activation bar: at the side, facing
 * towards the given x, of the activation bars of the lifeline covering the
 * given height, else at the dashed line.
 *
 * @param {Shape} element lifeline or activation bar
 * @param {number} y
 * @param {number} towardsX
 *
 * @return {number}
 */
export function getEndX(element, y, towardsX) {
  const lifeline = getLifeline(element);
  const x = getLifelineX(lifeline);

  const bars = (lifeline.children || []).filter(child => isExecution(child) && child.y <= y && y <= child.y + child.height);

  if (!bars.length) {
    return x;
  }

  return towardsX < x
    ? Math.min(...bars.map(bar => bar.x))
    : Math.max(...bars.map(bar => bar.x + bar.width));
}

const MIN_SELF_MESSAGE_WIDTH = 20;
const MIN_SELF_MESSAGE_HEIGHT = 10;

function clamp(value, min, max) {
  return Math.round(Math.min(Math.max(value, min), Math.max(min, max)));
}

/**
 * The height of a message: where it was started, where it was, or the middle of the source.
 */
function getY(connection, hints, source) {
  if (hints.connectionStart) {
    return hints.connectionStart.y;
  }

  if (connection.waypoints && connection.waypoints.length) {
    return connection.waypoints[0].y;
  }

  return source.y + source.height / 2;
}

function clampY(y, source, target) {
  const sourceRange = getMessageRange(source);
  const targetRange = getMessageRange(target);

  const min = Math.max(sourceRange.min, targetRange.min);
  const max = Math.min(sourceRange.max, targetRange.max);

  return Math.round(Math.min(Math.max(y, min), Math.max(min, max)));
}

function getMid(shape) {
  return {
    x: shape.x + shape.width / 2,
    y: shape.y + shape.height / 2
  };
}
