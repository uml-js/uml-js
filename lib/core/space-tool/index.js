import SpaceToolModule from 'diagram-js/lib/features/space-tool/index.js';

import SpaceToolPaletteProvider from './SpaceToolPaletteProvider.js';
import SpaceToolConnectionPreview from './SpaceToolConnectionPreview.js';

/**
 * The space tool of diagram-js in the palettes of all diagram types, its
 * preview showing connections to resized shapes as they will be.
 */
export default {
  __depends__: [ SpaceToolModule ],
  __init__: [ 'spaceToolPaletteProvider', 'spaceToolConnectionPreview' ],
  spaceToolPaletteProvider: [ 'type', SpaceToolPaletteProvider ],
  spaceToolConnectionPreview: [ 'type', SpaceToolConnectionPreview ]
};
