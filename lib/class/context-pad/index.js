import ContextPadModule from 'diagram-js/lib/features/context-pad/index.js';
import ConnectModule from 'diagram-js/lib/features/connect/index.js';
import CreateModule from 'diagram-js/lib/features/create/index.js';

import ReplaceMenuModule from '../../core/popup-menu/index.js';
import AutoPlaceModule from '../../core/auto-place/index.js';

import ClassPopupMenuModule from '../popup-menu/index.js';

import ClassContextPadProvider from './ClassContextPadProvider.js';

export default {
  __depends__: [
    ContextPadModule,
    ConnectModule,
    CreateModule,
    AutoPlaceModule,
    ReplaceMenuModule,
    ClassPopupMenuModule
  ],
  __init__: [ 'classContextPadProvider' ],
  classContextPadProvider: [ 'type', ClassContextPadProvider ]
};
