import DrilldownModule from '../../core/drilldown/index.js';

import ClassDrilldownProvider from './ClassDrilldownProvider.js';

export default {
  __depends__: [ DrilldownModule ],
  __init__: [ 'classDrilldownProvider' ],
  classDrilldownProvider: [ 'type', ClassDrilldownProvider ]
};
