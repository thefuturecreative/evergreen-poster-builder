// Runs layout checks off the main thread. See tests.js.
import '../assets/vendor/fontkit.umd.min.js';
import { loadFonts } from '../js/fonts.js';
import { runGroup } from './tests.js';

const faces = await loadFonts();
onmessage = (e) => postMessage(runGroup(e.data, faces));
postMessage({ ready: true });
