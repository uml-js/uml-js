import {
  append as svgAppend,
  create as svgCreate,
  remove as svgRemove
} from 'tiny-svg';

import { getWaypointsUpdatingConnections } from 'diagram-js/lib/features/space-tool/SpaceUtil.js';

import { isConnectionLabel } from '../util/ModelUtil.js';

import { derive, getAxis, getMovedLabels, getSpacedWaypoints } from './SpaceUtil.js';

const MARKER_DRAGGING = 'djs-dragging';

const VERY_LOW_PRIORITY = 100;


/**
 * Previews connections attached to moving or resizing shapes, and their
 * labels, as making space changes them (see SpaceUtil).
 *
 * The diagram-js preview (see SpaceToolPreview) moves connections between
 * moving or resizing shapes and their labels as a whole, as is the outcome
 * where connections attach to the edges of shapes. In UML diagrams they also
 * attach along shapes spanning the line, such as messages along lifelines.
 * Connections laid out again, attached to a moving or resizing shape at one
 * end only, are shown as they will be, too.
 */
export default function SpaceToolConnectionPreview(eventBus, canvas, graphicsFactory, previewSupport, layouter) {

  function init(context) {
    const { dragGroup, movingShapes, resizingShapes, direction, start } = context;

    const moving = new Set(movingShapes);

    // connections between moving shapes move as a whole, with their labels
    context.spacedConnections = getWaypointsUpdatingConnections(movingShapes, resizingShapes).filter(connection => {
      return !moving.has(connection.source) || !moving.has(connection.target);
    });

    context.movedLabels = getMovedLabels(movingShapes, resizingShapes, direction, start);

    [ ...context.spacedConnections, ...movingShapes.filter(isConnectionLabel) ].forEach(element => {
      const dragger = dragGroup.querySelector(`[data-preview-support-element-id="${ element.id }"]`);

      if (dragger) {
        svgRemove(dragger);
      }

      canvas.removeMarker(element, MARKER_DRAGGING);
    });

    context.spacedConnections.forEach(connection => canvas.addMarker(connection, MARKER_DRAGGING));

    context.movedLabels.forEach(label => {
      previewSupport.addDragger(label, dragGroup);

      canvas.addMarker(label, MARKER_DRAGGING);
    });

    context.spacedGroup = svgCreate('g', { class: 'djs-drag-group no-events' });

    svgAppend(canvas.getActiveLayer(), context.spacedGroup);
  }

  // after diagram-js SpaceToolPreview added its previews
  eventBus.on('spaceTool.move', VERY_LOW_PRIORITY, function(event) {
    const context = event.context;

    if (!context.dragGroup) {
      return;
    }

    if (!context.spacedGroup) {
      init(context);
    }

    const { direction, start } = context;

    const axis = getAxis(direction);
    const delta = { x: 0, y: 0, [axis]: event['d' + axis] };

    const moving = new Set(context.movingShapes);
    const resizing = new Set(context.resizingShapes);

    context.spacedGroup.replaceChildren();

    context.spacedConnections.forEach(connection => {
      const spaced = derive(connection, {
        waypoints: getSpacedWaypoints(connection, moving, resizing, delta, direction, start, layouter)
      });

      const gfx = svgCreate('g');
      const visual = svgCreate('g', { class: 'djs-visual' });

      svgAppend(gfx, visual);

      graphicsFactory.drawConnection(visual, spaced);

      previewSupport.addDragger(connection, context.spacedGroup, gfx);
    });
  });

  eventBus.on('spaceTool.cleanup', function(event) {
    const { spacedGroup, spacedConnections = [], movedLabels = [] } = event.context;

    if (spacedGroup) {
      svgRemove(spacedGroup);
    }

    [ ...spacedConnections, ...movedLabels ].forEach(element => canvas.removeMarker(element, MARKER_DRAGGING));
  });
}

SpaceToolConnectionPreview.$inject = [
  'eventBus',
  'canvas',
  'graphicsFactory',
  'previewSupport',
  'layouter'
];
