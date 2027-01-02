// English, the main language. The pages themselves (site/*.html, *.js) are written in it; here is what the build adds.
export default {
  code: 'en', dir: '', name: 'English', short: 'EN', locale: 'en_US', md: '.md',
  nav: 'Main', top: 'Home', does: 'What it does', how: 'How it works', glance: 'HubShip at a glance', uses: 'Uses', guide: 'Guides',
  about: 'A system of your own, placed on your own Cloudflare account.',
  learn: 'Learn', costs: 'What fits for free', use: 'Use', install: 'Set up HubShip', library: 'The library', build: 'Build', own: 'Build something like it',
  card: 'HubShip. A greenhouse, a house and a shop at the foot of the mountains',
  onThis: 'On this page', away: 'opens in a new window', prev: 'Previous', next: 'Next',
  places: { home: 'Home', farm: 'Fields, greenhouses, barns', shop: 'Shops, inns', factory: 'Factories, warehouses, machine rooms', wild: 'Hills, rivers, empty houses, schools, hobbies' },
  // the first word found in "What the node has" picks the drawing
  icons: [['CO2', 'co2'], ['leak sensor', 'water'], ['soil moisture', 'soil'], ['dissolved oxygen', 'fish'], ['weight', 'weight'], ['rain', 'rain'], ['air pressure', 'rain'], ['ultrasonic', 'level'], ['push button', 'button'], ['counting button', 'motion'], ['electric fence', 'current'], ['current', 'current'], ['vibration', 'current'], ['light sensor', 'machine'], ['magnetic', 'door'], ['motion', 'motion'], ['temperature', 'temp'], ['program', 'pc']],
  kinds: { temp: 'Temperature, humidity', door: 'Doors, traps', button: 'Buttons', co2: 'Air (CO2)', water: 'Leaks', soil: 'Soil', level: 'Water level', rain: 'Rain, weather', motion: 'People moving', current: 'Electricity, vibration', machine: 'Machines', weight: 'Weight', fish: 'Fish pens', screen: 'Screens', pc: 'Computers' },
  look: 'Collecting and looking is enough', power: { A: 'power and Wi-Fi', B: 'battery and Wi-Fi', C: 'battery and a long-range radio', D: 'a screen', E: 'a computer you already have' }, or: ', or ',
  takes: 'What it takes', board: 'A small computer', plus: ' + ', lower: s => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s, powerBy: 'Power and link', either: 'or', pair: { A: 'Socket and Wi-Fi', B: 'Battery and Wi-Fi', C: 'Battery and long-range radio' },
  part: 'What it has', many: 'How many', connect: 'Connects by', care: 'Take care', more: 'Details', all: n => `Show all ${n}`, onlyScreen: 'Only a screen', onlyProgram: 'Only a program', box: ['(see the box)', '(see the box above)'],
};
