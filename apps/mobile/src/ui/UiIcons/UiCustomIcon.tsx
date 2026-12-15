import { createNanoIconSet } from 'react-native-nano-icons'
import { withUniwind } from 'uniwind'

// Generated from assets/icons/*.svg by the react-native-nano-icons config
// plugin during prebuild. Icon names are derived from the file names and are
// fully typed from this map.
import glyphMap from '@assets/nanoicons/app-icons.glyphmap.json'

const NanoIcon = createNanoIconSet(glyphMap)

/**
 * Renders a project icon as a single native glyph rather than an SVG component
 * tree, which keeps repeated icons (list rows, tab bars, badges) cheap.
 */
const UiCustomIcon = withUniwind(NanoIcon)

export default UiCustomIcon
