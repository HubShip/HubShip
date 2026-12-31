// The version. It is the number in version.json at the top of the repository: the change that comes to the main branch
// raises it there. The running code cannot change it. (__VERSION__: a test gives itself a number.)
/* global __VERSION__ */
import file from '../../version.json';
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : file.version;
