import { isMessage } from '../../util/ElementUtil.js';

const LOW_PRIORITY = 500;


/**
 * An end of a message dragged off its lifeline, e.g. below its end, stays at
 * the lifeline, at the new height (see diagram-js BendpointMove). Messages are
 * laid out there by SequenceLayout, and the lifeline grows to hold them.
 */
export default function MessageBehavior(eventBus) {

  eventBus.on('bendpoint.move.hover', LOW_PRIORITY, function(event) {
    const { context, hover } = event;
    const connection = context.connection;

    if (!isMessage(connection) || context.type === 'updateWaypoints' || context.allowed) {
      return;
    }

    if (hover && !hover.parent) {
      context.allowed = { type: connection.type };
      context.source = connection.source;
      context.target = connection.target;
    }
  });
}

MessageBehavior.$inject = [
  'eventBus'
];
