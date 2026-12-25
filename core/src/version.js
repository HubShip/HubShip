// The release number, put in when the release is built (release/build.mjs). The running code cannot change it.
/* global __VERSION__ */
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '0.0.0-dev';
