// The version. It is the number in version.json at the top of the repository: whoever brings a change to the main branch
// raises it there. A release built the older way (release/build.mjs) puts its own number in instead. The running code
// cannot change it.
/* global __VERSION__ */
import file from '../../version.json';
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : file.version;
