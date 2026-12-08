import { isPrimaryButton } from 'diagram-js/lib/util/Mouse.js';

import { toCanvasCoordinates } from 'diagram-js/lib/features/bendpoints/BendpointUtil.js';

import { getApproxIntersection } from 'diagram-js/lib/util/LineIntersection.js';

import { derive } from '../../core/util/ModelUtil.js';

import { isMessage } from '../util/ElementUtil.js';

import { getHeightHints } from '../modeling/MessageLayouter.js';

const HIGH_PRIORITY = 1500;


/**
 * Moves the segments of messages, rather than diagram-js ConnectionSegmentMove,
 * which adds and removes segments where they meet the shapes connected,
 * lifelines and activation bars the messages lie across. A message is laid out
 * as dragged (see MessageLayouter): a straight message at another height, a
 * self message sent or received at another height (its upper or lower
 * segment) or wider (its vertical segment).
 *
 * The ends of messages are moved or reconnected by diagram-js BendpointMove.
 */
export default function MessageMove(eventBus, dragging, canvas, elementRegistry, graphicsFactory, layouter, modeling) {

  eventBus.on('element.mousedown', HIGH_PRIORITY, function(event) {
    const { element: connection, originalEvent } = event;

    if (!isMessage(connection) || !originalEvent || !isPrimaryButton(originalEvent)) {
      return;
    }

    const position = toCanvasCoordinates(canvas, originalEvent);
    const waypoints = connection.waypoints;
    const intersection = getApproxIntersection(waypoints, position);

    if (!intersection || intersection.bendpoint && (intersection.index === 0 || intersection.index === waypoints.length - 1)) {
      return;
    }

    const segment = getNearestSegment(waypoints, position);
    const axis = waypoints[segment].y === waypoints[segment + 1].y ? 'y' : 'x';

    dragging.init(originalEvent, position, 'message.move', {
      cursor: axis === 'y' ? 'resize-ns' : 'resize-ew',
      data: {
        connection,
        context: { connection, segment, axis, original: waypoints }
      }
    });

    return true;
  });

  eventBus.on('message.move.move', function(event) {
    const context = event.context;
    const { connection, segment, axis, original } = context;

    const delta = event['d' + axis];

    const dragged = derive(connection, {
      waypoints: original.map((point, index) => {
        return index === segment || index === segment + 1 ? { ...point, [axis]: point[axis] + delta } : point;
      })
    });

    context.waypoints = layouter.layoutConnection(dragged, getHeightHints(dragged));

    redraw(connection, context.waypoints);
  });

  eventBus.on('message.move.end', function(event) {
    const { connection, segment, original, waypoints } = event.context;

    const moved = waypoints && waypoints.some((point, index) => {
      return !original[index] || point.x !== original[index].x || point.y !== original[index].y;
    });

    if (moved) {
      modeling.updateWaypoints(connection, waypoints, {
        segmentMove: { segmentStartIndex: segment, newSegmentStartIndex: segment }
      });
    }
  });

  eventBus.on('message.move.cleanup', function(event) {
    redraw(event.context.connection, event.context.connection.waypoints);
  });

  function redraw(connection, waypoints) {
    graphicsFactory.update('connection', derive(connection, { waypoints }), elementRegistry.getGraphics(connection));
  }
}

MessageMove.$inject = [
  'eventBus',
  'dragging',
  'canvas',
  'elementRegistry',
  'graphicsFactory',
  'layouter',
  'modeling'
];

/**
 * @return {number} the index of the start of the segment nearest to a point
 */
function getNearestSegment(waypoints, point) {
  let nearest = 0;
  let distance = Infinity;

  for (let index = 0; index < waypoints.length - 1; index++) {
    const segmentDistance = getDistance(point, waypoints[index], waypoints[index + 1]);

    if (segmentDistance < distance) {
      nearest = index;
      distance = segmentDistance;
    }
  }

  return nearest;
}

/**
 * @return {number} the distance of a point from a horizontal or vertical segment
 */
function getDistance(point, start, end) {
  const x = Math.min(Math.max(point.x, Math.min(start.x, end.x)), Math.max(start.x, end.x));
  const y = Math.min(Math.max(point.y, Math.min(start.y, end.y)), Math.max(start.y, end.y));

  return Math.hypot(point.x - x, point.y - y);
}
