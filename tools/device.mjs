// A stand-in device, to try the product without hardware. It uses the earlier JavaScript library (test/earlier/device.js)
// exactly as a real program would: a temperature at the hub's pace, a "led" that can be set, Commands carried out once.
//
//   node tools/device.mjs <ws://… or wss://… address of the device>   stays connected
//   node tools/device.mjs <http://… or https://… address>             visits now and then
//
// While it runs: "p" and Enter is the Event "press"; "o" and Enter opens or closes its door (a State).
import { createInterface } from 'node:readline';
import { Device } from '../test/earlier/device.js';

const address = process.argv[2];
if (!/^(wss?|https?):\/\/[^/]+\/[\w.-]+$/.test(address ?? '')) { console.error('usage: device.mjs <address shown when the device was added>'); process.exit(2); }
const say = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

let door = 'closed';
const device = new Device(address, { log: say });
device.state({ fw: 'stand-in 2', led: 'off', door });
device.onMeasure(() => ({ temp: Math.round((21 + 3 * Math.sin(Date.now() / 600_000) + Math.random() * 0.4) * 100) / 100 }));
device.onDesired((want) => { say('should be', JSON.stringify(want)); if (want.led !== undefined) { device.state({ led: want.led }); device.flush(); } });
device.onCommand('beep', (args) => { say('beep', JSON.stringify(args)); return 'ok'; });
device.onShow((boards) => say('shows', JSON.stringify(boards)));
device.start();
createInterface({ input: process.stdin }).on('line', (l) => {
  if (l.trim() === 'p') device.event('press');
  if (l.trim() === 'o') { door = door === 'open' ? 'closed' : 'open'; say('door is', door); device.state({ door }); }
  device.flush();
});
