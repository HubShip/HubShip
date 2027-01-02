// A pretend device, to try the product without hardware. It uses the JavaScript library as a real program would.
//
//   node tools/device.mjs <connection URL> [identifier]      (without one: pretend-1)
//
// It sends the temperature every "interval" seconds (a setting; 10 without one), has a light (the setting "light"), and
// beeps (the Command "beep"). "l" and Enter turns the light over at the device itself; "b" and Enter presses its button
// (a record in the channel "button").
import { createInterface } from 'node:readline';
import { Device } from '../clients/js/device.js';

const [url, id = 'pretend-1'] = process.argv.slice(2);
if (!/^https?:\/\/[^/]+(\/[\w-]+){1,2}$/.test(url ?? '')) { console.error('usage: device.mjs <connection URL> [identifier]'); process.exit(2); }
const say = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

const device = new Device({ url, id, model: 'pretend', version: '1', keep: false, log: say });
let light = 'off', interval = 10, timer;
const measure = () => device.send('climate', { temp: Math.round((21 + 3 * Math.sin(Date.now() / 600_000) + Math.random() * 0.4) * 100) / 100 });
const pace = () => { clearInterval(timer); timer = setInterval(measure, interval * 1000); };
device.onSettings((s) => {
  say('settings', JSON.stringify(s));
  light = s.light ?? light;
  if (Number(s.interval) >= 1 && Number(s.interval) !== interval) { interval = Number(s.interval); pace(); }
  device.report({ light, interval });
});
device.onCommand('beep', (args) => { say('beep', JSON.stringify(args ?? {})); return true; });
device.start(); measure(); pace();
createInterface({ input: process.stdin }).on('line', (l) => {
  if (l.trim() === 'b') device.send('button', { pressed: true });
  if (l.trim() === 'l') { light = light === 'on' ? 'off' : 'on'; say('light', light); device.change({ light }); device.report({ light, interval }); }
});
