import DraggingModule from 'diagram-js/lib/features/dragging/index.js';

import MessageMove from './MessageMove.js';

export default {
  __depends__: [ DraggingModule ],
  __init__: [ 'messageMove' ],
  messageMove: [ 'type', MessageMove ]
};
