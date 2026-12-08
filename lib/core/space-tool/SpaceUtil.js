import { getWaypointsUpdatingConnections, resizeBounds } from 'diagram-js/lib/features/space-tool/SpaceUtil.js';

import {
  getMovedSourceAnchor,
  getMovedTargetAnchor,
  getResizedSourceAnchor,
  getResizedTargetAnchor
} from 'diagram-js/lib/features/modeling/cmd/helper/AnchorsHelper.js';

/**
 * What making space does to connections and their labels, shared by the
 * command and its preview: connections attached to moving or resizing shapes
 * at both ends move their waypoints beyond the line, as diagram-js
 * SpaceToolHandler moves them, the others are laid out again; their labels
 * beyond the line move (see LabelBehavior).
 */

/**
 * @param {string} direction n, s, e or w
 *
 * @return {string} x or y
 */
export function getAxis(direction) {
  return /e|w/.test(direction) ? 'x' : 'y';
}

/**
 * @return {boolean} whether a position is beyond the line space is made at
 */
export function isBeyond(position, start, direction) {
  return /e|s/.test(direction) ? position > start : position < start;
}

/**
 * @param {Connection} connection attached to a moving or resizing shape
 * @param {Set<Shape>} moving
 * @param {Set<Shape>} resizing
 * @param {Point} delta
 * @param {string} direction
 * @param {number} start
 * @param {Layouter} layouter
 *
 * @return {Point[]} the waypoints of the connection once space is made,
 *   the shapes not yet moved or resized
 */
export function getSpacedWaypoints(connection, moving, resizing, delta, direction, start, layouter) {
  const axis = getAxis(direction);

  const spaced = shape => {
    if (moving.has(shape)) {
      return derive(shape, { x: shape.x + delta.x, y: shape.y + delta.y });
    }

    return resizing.has(shape) ? derive(shape, resizeBounds(shape, direction, delta)) : shape;
  };

  const { source, target } = connection;

  if ((moving.has(source) || resizing.has(source)) && (moving.has(target) || resizing.has(target))) {
    return connection.waypoints.map(point => isBeyond(point[axis], start, direction) ? { ...point, [axis]: point[axis] + delta[axis] } : point);
  }

  const laidOut = derive(connection, { source: spaced(source), target: spaced(target) });

  const hints = moving.has(source) ? { connectionStart: getMovedSourceAnchor(laidOut, laidOut.source, delta) }
    : moving.has(target) ? { connectionEnd: getMovedTargetAnchor(laidOut, laidOut.target, delta) }
      : resizing.has(source) ? { connectionStart: getResizedSourceAnchor(laidOut, laidOut.source, source) }
        : { connectionEnd: getResizedTargetAnchor(laidOut, laidOut.target, target) };

  return layouter.layoutConnection(laidOut, hints);
}

/**
 * @return {Element} an element with the given properties, otherwise the same,
 *   not changing it: its relations to others are not set (see diagram-js model)
 */
export function derive(element, properties) {
  const descriptors = Object.fromEntries(Object.entries(properties).map(([ key, value ]) => [ key, { value, writable: true } ]));

  return Object.create(element, descriptors);
}

/**
 * @return {Shape[]} the labels of the connections attached to moving or
 *   resizing shapes whose middle is beyond the line
 */
export function getMovedLabels(movingShapes, resizingShapes, direction, start) {
  const axis = getAxis(direction);
  const size = axis === 'x' ? 'width' : 'height';

  return getWaypointsUpdatingConnections(movingShapes, resizingShapes)
    .flatMap(connection => connection.labels)
    .filter(label => label.parent && isBeyond(label[axis] + label[size] / 2, start, direction));
}
