import { install } from 'react-native-quick-crypto'

/**
 * Installs native `global.crypto` (including `getRandomValues`) and
 * `global.Buffer` over JSI, replacing the react-native-get-random-values
 * polyfill with a C/C++ implementation.
 *
 * Imported for its side effect so it runs before any module that touches
 * crypto at import time.
 */
install()
