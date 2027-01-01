# hubship (JavaScript)

Connects a program to your own [HubShip](https://github.com/HubShip/HubShip) as a device: it sends records, and receives settings and Commands. For Node.js 22.4 or later, and browsers. It needs no other package.

```js
import { Device } from 'hubship';

const device = new Device({ url: 'https://<address>/<connection>', id: 'desk-pc' });
device.onSettings((s) => console.log('light', s.light));
device.onCommand('beep', (args) => true);
device.start();
device.send('climate', { temp: 23.5 });
```

How to use it: [The library](https://github.com/HubShip/HubShip/blob/main/docs/guide/library.md). All calls and options are at the top of [device.js](device.js).

Tests: `node --test test/client-js.test.mjs` at the top of the repository.
