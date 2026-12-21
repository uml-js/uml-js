import CreateModule from 'diagram-js/lib/features/create/index.js';
import SelectionModule from 'diagram-js/lib/features/selection/index.js';

import ReplaceMenuModule from '../../core/popup-menu/index.js';
import AutoPlaceModule from '../../core/auto-place/index.js';

import ReplaceMenuProvider from './ReplaceMenuProvider.js';
import ShowClassifierMenuProvider from './ShowClassifierMenuProvider.js';

export default {
  __depends__: [ ReplaceMenuModule, CreateModule, SelectionModule, AutoPlaceModule ],
  __init__: [ 'replaceMenuProvider', 'showClassifierMenuProvider' ],
  replaceMenuProvider: [ 'type', ReplaceMenuProvider ],
  showClassifierMenuProvider: [ 'type', ShowClassifierMenuProvider ]
};
