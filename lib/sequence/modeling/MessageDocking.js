import inherits from 'inherits-browser';

import CroppingConnectionDocking from 'diagram-js/lib/layout/CroppingConnectionDocking.js';

import { isMessage } from '../util/ElementUtil.js';


/**
 * Messages are not cropped to the shapes they connect: MessageLayouter ends
 * them where they attach, at the dashed line of a lifeline or the side of an
 * activation bar, and a self message lies across the outline of both. Other
 * connections, such as those of notes, are cropped as in diagram-js.
 */
export default function MessageDocking(elementRegistry, graphicsFactory) {
  CroppingConnectionDocking.call(this, elementRegistry, graphicsFactory);
}

inherits(MessageDocking, CroppingConnectionDocking);

MessageDocking.$inject = [
  'elementRegistry',
  'graphicsFactory'
];

MessageDocking.prototype.getCroppedWaypoints = function(connection, source, target) {
  if (isMessage(connection)) {
    return connection.waypoints;
  }

  return CroppingConnectionDocking.prototype.getCroppedWaypoints.call(this, connection, source, target);
};
