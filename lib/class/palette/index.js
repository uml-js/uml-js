import PaletteModule from 'diagram-js/lib/features/palette/index.js';
import CreateModule from 'diagram-js/lib/features/create/index.js';
import HandToolModule from 'diagram-js/lib/features/hand-tool/index.js';
import LassoToolModule from 'diagram-js/lib/features/lasso-tool/index.js';

import ClassPopupMenuModule from '../popup-menu/index.js';

import ClassPaletteProvider from './ClassPaletteProvider.js';

export default {
  __depends__: [
    PaletteModule,
    CreateModule,
    HandToolModule,
    LassoToolModule,
    ClassPopupMenuModule
  ],
  __init__: [ 'classPaletteProvider' ],
  classPaletteProvider: [ 'type', ClassPaletteProvider ]
};
