// Check 40: the same records, kept in four shapes in one SQLite. How many rows are written and read for the same questions.
import { DurableObject } from 'cloudflare:workers';
const DEV = 20, STEP = 300, DAYS = 90, T0 = 1767225600, N = DAYS * 86400 / STEP, END = T0 + N * STEP, DAY = 86400;
// one record: temp, hum, co2, door (0/1), lot (text, changes every 6 hours)
const REC = `SELECT d.v dev, ${T0} + n.v*${STEP} t,
  round(20 + 8*sin(n.v*6.28318/288) + (d.v%5) + (n.v*7919 % 100)/50.0, 1) temp, 40 + (n.v*31 % 30) hum, 400 + (n.v*17 % 600) co2,
  (n.v % 24 < 2) door, 'L' || (n.v/72) lot FROM n, d`;
const SEQ = (a, b) => `WITH RECURSIVE n(v) AS (SELECT ${a} UNION ALL SELECT v+1 FROM n WHERE v < ${b - 1}), d(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM d WHERE v < ${DEV}), r AS (${REC})`;
const BODY = `json_object('temp',temp,'hum',hum,'co2',co2,'door',door,'lot',lot)`;
const J = (k) => `json_extract(body,'$.${k}')`, E = (k) => `json_extract(e.value,'$.${k}')`;
const NAMES = ['temp', 'hum', 'co2', 'door', 'lot'], ser = (k, d = 'dev') => `(${d}*10+${NAMES.indexOf(k)})`;
const day = END - DAY, week = END - 7 * DAY, month = END - 30 * DAY;
const devs = `WITH RECURSIVE d(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM d WHERE v < ${DEV})`;
const SHAPES = {
  // one send = one row
  record: {
    make: ['CREATE TABLE rec (dev INT, t INT, body TEXT, PRIMARY KEY (dev,t)) WITHOUT ROWID'],
    fill: (a, b) => [`${SEQ(a, b)} INSERT INTO rec SELECT dev,t,${BODY} FROM r`],
    one: [`INSERT INTO rec VALUES (1,${END},'{"temp":21.5,"hum":40,"co2":500,"door":0,"lot":"L9"}')`],
    q: {
      line: `SELECT t,${J('temp')} v FROM rec WHERE dev=1 AND t>=${day}`,
      days: `SELECT t/86400 g,avg(${J('temp')}) v FROM rec WHERE dev=1 GROUP BY g`,
      side: `SELECT dev,t/3600 g,avg(${J('temp')}) v FROM rec WHERE dev IN (${devs} SELECT v FROM d) AND t>=${day} GROUP BY dev,g`,
      now: `${devs} SELECT v,(SELECT body FROM rec WHERE dev=d.v ORDER BY t DESC LIMIT 1) b FROM d`,
      over: `SELECT dev,t,${J('temp')} v FROM rec WHERE dev IN (${devs} SELECT v FROM d) AND t>=${week} AND ${J('temp')}>32`,
      withdoor: `SELECT t,${J('temp')} v FROM rec WHERE dev=1 AND t>=${month} AND ${J('door')}=1`,
      lot: `SELECT dev,t,${J('temp')} v FROM rec WHERE ${J('lot')}='L100'`,
      all: `SELECT dev,t/86400 g,avg(${J('temp')}) v FROM rec GROUP BY dev,g`,
    },
    del: `DELETE FROM rec WHERE dev=1 AND t>=${END - 3600} AND t<${END}`,
  },
  // one value = one row
  value: {
    make: ['CREATE TABLE val (s INT, t INT, v, PRIMARY KEY (s,t)) WITHOUT ROWID'],
    fill: (a, b) => NAMES.map((k) => `${SEQ(a, b)} INSERT INTO val SELECT ${ser(k)},t,${k} FROM r`),
    one: [`INSERT INTO val VALUES (10,${END},21.5),(11,${END},40),(12,${END},500),(13,${END},0),(14,${END},'L9')`],
    q: {
      line: `SELECT t,v FROM val WHERE s=10 AND t>=${day}`,
      days: `SELECT t/86400 g,avg(v) v FROM val WHERE s=10 GROUP BY g`,
      side: `SELECT s,t/3600 g,avg(v) v FROM val WHERE s IN (${devs} SELECT v*10 FROM d) AND t>=${day} GROUP BY s,g`,
      now: `${devs} SELECT d.v,k.value,(SELECT v FROM val WHERE s=d.v*10+k.value ORDER BY t DESC LIMIT 1) b FROM d, json_each('[0,1,2,3,4]') k`,
      over: `SELECT s,t,v FROM val WHERE s IN (${devs} SELECT v*10 FROM d) AND t>=${week} AND v>32`,
      withdoor: `SELECT a.t,a.v FROM val b JOIN val a ON a.s=10 AND a.t=b.t WHERE b.s=13 AND b.t>=${month} AND b.v=1`,
      lot: `SELECT a.s,a.t,a.v FROM val b JOIN val a ON a.s=b.s-4 AND a.t=b.t WHERE b.s IN (${devs} SELECT v*10+4 FROM d) AND b.v='L100'`,
      all: `SELECT s,t/86400 g,avg(v) v FROM val WHERE s IN (${devs} SELECT v*10 FROM d) GROUP BY s,g`,
    },
    del: `DELETE FROM val WHERE s BETWEEN 10 AND 14 AND t>=${END - 3600} AND t<${END}`,
  },
  // one hour of one device = one row (the row is written again with each send)
  hour: {
    make: ['CREATE TABLE hr (dev INT, h INT, body TEXT, PRIMARY KEY (dev,h)) WITHOUT ROWID'],
    fill: (a, b) => [`${SEQ(a, b)} INSERT INTO hr SELECT dev,t/3600,json_group_array(json_object('t',t,'temp',temp,'hum',hum,'co2',co2,'door',door,'lot',lot)) FROM r GROUP BY dev,t/3600`],
    one: [`INSERT INTO hr VALUES (1,${END / 3600},'[{"t":${END},"temp":21.5}]') ON CONFLICT DO UPDATE SET body=json_insert(body,'$[#]',json('{"t":1,"temp":21.5,"hum":40,"co2":500,"door":0,"lot":"L9"}'))`],
    q: {
      line: `SELECT ${E('t')} t,${E('temp')} v FROM hr, json_each(hr.body) e WHERE dev=1 AND h>=${day / 3600}`,
      days: `SELECT h/24 g,avg(${E('temp')}) v FROM hr, json_each(hr.body) e WHERE dev=1 GROUP BY g`,
      side: `SELECT dev,h g,avg(${E('temp')}) v FROM hr, json_each(hr.body) e WHERE dev IN (${devs} SELECT v FROM d) AND h>=${day / 3600} GROUP BY dev,h`,
      now: `${devs} SELECT v,(SELECT json_extract(body,'$[#-1]') FROM hr WHERE dev=d.v ORDER BY h DESC LIMIT 1) b FROM d`,
      over: `SELECT dev,${E('t')} t,${E('temp')} v FROM hr, json_each(hr.body) e WHERE dev IN (${devs} SELECT v FROM d) AND h>=${week / 3600} AND ${E('temp')}>32`,
      withdoor: `SELECT ${E('t')} t,${E('temp')} v FROM hr, json_each(hr.body) e WHERE dev=1 AND h>=${month / 3600} AND ${E('door')}=1`,
      lot: `SELECT dev,${E('t')} t,${E('temp')} v FROM hr, json_each(hr.body) e WHERE ${E('lot')}='L100'`,
      all: `SELECT dev,h/24 g,avg(${E('temp')}) v FROM hr, json_each(hr.body) e GROUP BY dev,g`,
    },
    del: `DELETE FROM hr WHERE dev=1 AND h=${END / 3600 - 1}`,
  },
};
// one send = one row, and the hourly sums of the numbers beside it; and an index on one chosen field
SHAPES.sums = {
  ...SHAPES.record,
  make: [...SHAPES.record.make, 'CREATE TABLE sum (dev INT, k TEXT, h INT, n INT, lo REAL, hi REAL, s REAL, PRIMARY KEY (k,dev,h)) WITHOUT ROWID', `CREATE INDEX lot ON rec(${J('lot')}) WHERE ${J('lot')} IS NOT NULL`],
  fill: (a, b) => [...SHAPES.record.fill(a, b), ...['temp', 'hum', 'co2', 'door'].map((k) => `${SEQ(a, b)} INSERT INTO sum SELECT dev,'${k}',t/3600,count(*),min(${k}),max(${k}),sum(${k}) FROM r GROUP BY dev,t/3600`)],
  one: [...SHAPES.record.one, `INSERT INTO sum SELECT 1,key,${END / 3600},1,value,value,value FROM json_each('{"temp":21.5,"hum":40,"co2":500,"door":0}') WHERE true ON CONFLICT DO UPDATE SET n=n+1,lo=min(lo,excluded.lo),hi=max(hi,excluded.hi),s=s+excluded.s`],
  q: { ...SHAPES.record.q,
    days: `SELECT h/24 g,sum(s)/sum(n) v FROM sum WHERE k='temp' AND dev=1 GROUP BY g`,
    side: `SELECT dev,h g,s/n v FROM sum WHERE k='temp' AND dev IN (${devs} SELECT v FROM d) AND h>=${day / 3600}`,
    lot: `SELECT dev,t,${J('temp')} v FROM rec WHERE ${J('lot')}='L100'`,
    all: `SELECT dev,h/24 g,sum(s)/sum(n) v FROM sum WHERE k='temp' GROUP BY dev,g` },
};
// One device, two unrelated kinds: room (every minute) and work (10 a day), 30 days. Without the kind in the key, with an index on it, and with the kind in the key.
const M = 30 * 1440, mixed = (cols) => [`WITH RECURSIVE n(v) AS (SELECT 0 UNION ALL SELECT v+1 FROM n WHERE v < ${M - 1}) INSERT INTO rec(${cols}) SELECT 1,'room',${T0}+v*60,json_object('temp',20+v%10) FROM n`,
  `WITH RECURSIVE n(v) AS (SELECT 0 UNION ALL SELECT v+1 FROM n WHERE v < 299) INSERT INTO rec(${cols}) SELECT 1,'work',${T0}+v*8640+30,json_object('lot','L'||v) FROM n`];
const kinds = (key, index) => ({
  make: [`CREATE TABLE rec (dev INT, kind TEXT, t INT, body TEXT, PRIMARY KEY (${key})) WITHOUT ROWID`, ...(index ? ['CREATE INDEX k ON rec(dev,kind,t)'] : [])],
  fill: () => mixed('dev,kind,t,body'),
  one: [`INSERT INTO rec VALUES (1,'work',${T0 + M * 60},'{"lot":"L9"}')`],
  q: {
    work: `SELECT t,body FROM rec WHERE dev=1 AND kind='work'`,
    worklast: `SELECT t,body FROM rec WHERE dev=1 AND kind='work' AND t<${T0 + M * 60} ORDER BY t DESC LIMIT 1`,
    room: `SELECT t,body FROM rec WHERE dev=1 AND kind='room' AND t>=${T0 + M * 60 - DAY}`,
    both: `SELECT t,kind,body FROM rec WHERE dev=1 ${key === 'dev,kind,t' ? "AND kind IN ('room','work') " : ''}AND t>=${T0 + M * 60 - DAY} ORDER BY t`,
  } });
SHAPES.mixed = kinds('dev,t,kind'); SHAPES.mixedindex = kinds('dev,t,kind', true); SHAPES.mixedkey = kinds('dev,kind,t');
// 100 devices, two kinds: room (every 10 minutes) and work (10 a day each), 30 days. Which comes first in the key?
const R = 30 * 144, LAST = T0 + 30 * DAY, D100 = 'WITH RECURSIVE d(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM d WHERE v < 100)';
const order = (key) => { const each = key !== 'kind,t,dev', devs = each ? `AND dev IN (${D100} SELECT v FROM d)` : ''; return {
  make: [`CREATE TABLE rec (kind TEXT, dev INT, t INT, body TEXT, PRIMARY KEY (${key})) WITHOUT ROWID`],
  fill: () => [`WITH RECURSIVE n(v) AS (SELECT 0 UNION ALL SELECT v+1 FROM n WHERE v < ${R - 1}), d(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM d WHERE v < 100) INSERT INTO rec SELECT 'room',d.v,${T0}+n.v*600+d.v,json_object('temp',20+n.v%10) FROM n,d`,
    `WITH RECURSIVE n(v) AS (SELECT 0 UNION ALL SELECT v+1 FROM n WHERE v < 299), d(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM d WHERE v < 100) INSERT INTO rec SELECT 'work',d.v,${T0}+n.v*8640+d.v,json_object('lot','L'||n.v) FROM n,d`],
  one: [`INSERT INTO rec VALUES ('work',1,${LAST + 9},'{"lot":"L9"}')`],
  q: {
    alldev: `SELECT dev,t,body FROM rec WHERE kind='room' ${devs} AND t>=${LAST - DAY}`,
    onedev: `SELECT t,body FROM rec WHERE kind='room' AND dev=7 AND t>=${LAST - DAY}`,
    onemonth: `SELECT t,body FROM rec WHERE kind='room' AND dev=7`,
    now: `${D100} SELECT v,(SELECT body FROM rec WHERE kind='room' AND dev=d.v ORDER BY t DESC LIMIT 1) b FROM d`,
    newest: `SELECT dev,t,body FROM rec WHERE kind='work' ${devs} ORDER BY t DESC LIMIT 50`,
    newestday: `SELECT dev,t,body FROM rec WHERE kind='work' ${devs} AND t>=${LAST - DAY} ORDER BY t DESC LIMIT 50`,
  } }; };
SHAPES.devkind = order('dev,kind,t'); SHAPES.kinddev = order('kind,dev,t'); SHAPES.kindtime = order('kind,t,dev');
// The same 100 devices, with tags on the device: 10 of them have the tag "1F".
const TAG = `dev IN (SELECT device.id FROM device, json_each(device.tags) g WHERE g.value='1F')`;
SHAPES.tagged = { ...SHAPES.kinddev,
  make: [...SHAPES.kinddev.make, 'CREATE TABLE device (id INTEGER PRIMARY KEY, tags TEXT)'],
  fill: () => [...SHAPES.kinddev.fill(), `${D100} INSERT INTO device SELECT v, CASE WHEN v%10=0 THEN '["1F","north"]' ELSE '["2F"]' END FROM d`],
  q: {
    tagday: `SELECT dev,t,body FROM rec WHERE kind='room' AND ${TAG} AND t>=${LAST - DAY}`,
    joinday: `SELECT r.dev,r.t,r.body FROM device d, json_each(d.tags) g, rec r WHERE g.value='1F' AND r.kind='room' AND r.dev=d.id AND r.t>=${LAST - DAY}`,
    tagmonth: `SELECT dev,t,body FROM rec WHERE kind='room' AND ${TAG}`,
    allday: `SELECT dev,t,body FROM rec WHERE kind='room' AND dev IN (SELECT id FROM device) AND t>=${LAST - DAY}`,
  } };
// Worked out when read, against the same number stored beforehand ("vpd"). 20 devices, every 5 minutes, 30 days; "kwh" is a meter that goes back to 0 once.
const H30 = T0 + 30 * DAY, X = (t, h) => `((217*6.1078*pow(10,7.5*${t}/(${t}+237.3))/(${t}+273.15))*(100-${h})/100)`, V = X(J('temp'), J('hum'));
const C = (v) => ({
  graph: `SELECT t,${v} v FROM rec WHERE dev=1 AND t>=${H30 - DAY}`,
  hourly: `SELECT t/3600 g,avg(${v}) v FROM rec WHERE dev=1 AND t>=${H30 - 7 * DAY} GROUP BY g`,
  side: `SELECT dev,t/86400 g,max(${v}) v FROM rec GROUP BY dev,g`,
  over: `SELECT dev,t,${v} v FROM rec WHERE dev IN (${devs} SELECT v FROM d) AND t>=${H30 - 7 * DAY} AND ${v}>12`,
});
const P = (o, x) => Object.fromEntries(Object.entries(o).map(([k, q]) => [k + x, q]));
SHAPES.calc = { make: SHAPES.record.make,
  fill: () => [`WITH RECURSIVE n(v) AS (SELECT 0 UNION ALL SELECT v+1 FROM n WHERE v < ${30 * 288 - 1}), d(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM d WHERE v < 20), r AS (SELECT d.v dev, ${T0}+n.v*300 t, 18+(n.v+d.v*7)%20 temp, 40+(n.v*31)%30 hum, CASE WHEN n.v<4000 THEN n.v ELSE n.v-4000 END kwh FROM n,d)
    INSERT INTO rec SELECT dev,t,json_object('temp',temp,'hum',hum,'kwh',kwh,'vpd',${X('temp', 'hum')}) FROM r`],
  q: { ...P(C(V), '_calc'), ...P(C(J('vpd')), '_stored'),
    meterday: `SELECT t/86400 g,sum(CASE WHEN k>=p THEN k-p ELSE k END) v FROM (SELECT t,${J('kwh')} k,lag(${J('kwh')}) OVER (ORDER BY t) p FROM rec WHERE dev=1) WHERE p IS NOT NULL GROUP BY g`,
    twodevices: `SELECT a.t,json_extract(a.body,'$.temp')-json_extract(b.body,'$.temp') v FROM rec a JOIN rec b ON b.dev=2 AND b.t=a.t WHERE a.dev=1 AND a.t>=${H30 - DAY}`,
    offset: `SELECT t/86400 g,avg(${J('temp')}-CASE WHEN dev=1 AND t>=${H30 - 10 * DAY} THEN 0.5 ELSE 0 END) v FROM rec WHERE dev=1 GROUP BY g`,
    ofmean: `SELECT ${X('tt', 'hh')} v FROM (SELECT avg(${J('temp')}) tt,avg(${J('hum')}) hh FROM rec WHERE dev=1 AND t>=${H30 - DAY})`,
    meanof: `SELECT avg(${V}) v FROM rec WHERE dev=1 AND t>=${H30 - DAY}`,
  } };
export class Box extends DurableObject {
  run(q) { const c = this.ctx.storage.sql.exec(q); let n = 0, x = 0; for (const r of c) { n++; x += typeof r.v === 'number' ? r.v : 0; } return { rows: n, sum: Math.round(x * 100) / 100, read: c.rowsRead, written: c.rowsWritten }; }
  async fetch(req) {
    const u = new URL(req.url), s = SHAPES[u.searchParams.get('shape')], what = u.searchParams.get('do'), sql = this.ctx.storage.sql;
    if (what === 'make') { for (const q of s.make) sql.exec(q); return Response.json({ n: N, records: N * DEV }); }
    if (what === 'fill') { for (const q of s.fill(+u.searchParams.get('a'), +u.searchParams.get('b'))) this.run(q); return Response.json({}); }
    if (what === 'arrive') { // fields added on arrival, the one before read from the same table. A meter (+1 each, back to 0 once) and a door.
      const LATE = u.searchParams.get('late') === '1', n = 2880, count = { read: 0, written: 0 };
      sql.exec('DROP TABLE IF EXISTS a'); sql.exec('CREATE TABLE a (dev INT, t INT, body TEXT, PRIMARY KEY (dev,t)) WITHOUT ROWID');
      const go = (q, ...b) => { const c = sql.exec(q, ...b), r = c.toArray(); count.read += c.rowsRead; count.written += c.rowsWritten; return r; };
      const order = Array.from({ length: n }, (_, i) => i); if (LATE) { const x = order.splice(1000, 50); order.splice(1500, 0, ...x); } // 50 records come later than the ones after them
      for (const i of order) { const t = T0 + i * 300, kwh = i < 2000 ? i : i - 2000, b = { kwh, open: i % 10 < 3 ? 1 : 0 };
        const p = go('SELECT t,body FROM a WHERE dev=1 AND t<? ORDER BY t DESC LIMIT 1', t)[0]; if (p) { const o = JSON.parse(p.body); b.kwh_up = kwh >= o.kwh ? kwh - o.kwh : kwh; b.open_s = o.open ? t - p.t : 0; }
        go('INSERT INTO a VALUES (1,?,?)', t, JSON.stringify(b)); }
      const one = (q) => this.run(q);
      return Response.json({ sends: n, ...count,
        addedUp: one(`SELECT t/86400 g,sum(${J('kwh_up')}) v FROM a WHERE dev=1 GROUP BY g`), lagUp: one(`SELECT t/86400 g,sum(CASE WHEN k>=p THEN k-p ELSE k END) v FROM (SELECT t,${J('kwh')} k,lag(${J('kwh')}) OVER (ORDER BY t) p FROM a WHERE dev=1) WHERE p IS NOT NULL GROUP BY g`),
        addedOpen: one(`SELECT sum(${J('open_s')}) v FROM a WHERE dev=1`), lagOpen: one(`SELECT sum(CASE WHEN o THEN t-p ELSE 0 END) v FROM (SELECT t,lag(t) OVER (ORDER BY t) p,lag(${J('open')}) OVER (ORDER BY t) o FROM a WHERE dev=1)`),
        backfill: one(`UPDATE a SET body=json_set(body,'$.x',1) WHERE dev=1`) });
    }
    if (what === 'sample') { // what one send writes: the record tables of the Sandbox IoT, and ours (with a number at the end of the key)
      const out = {}, w = (name, ...qs) => { out[name] = 0; for (const q of qs) { const c = sql.exec(q); c.toArray(); out[name] += c.rowsWritten; } };
      const no = (q) => { try { sql.exec(q).toArray(); return 'stored'; } catch (e) { return 'REFUSED: ' + e.message.slice(0, 70); } };
      sql.exec(`DROP TABLE IF EXISTS records; CREATE TABLE records (id INTEGER PRIMARY KEY, channel TEXT NOT NULL, time_ms INT NOT NULL, received_ms INT NOT NULL, device TEXT, data TEXT NOT NULL); CREATE INDEX r1 ON records (channel,time_ms,id); CREATE INDEX r2 ON records (channel,device,time_ms) WHERE device IS NOT NULL;
        DROP TABLE IF EXISTS fields; CREATE TABLE fields (channel TEXT, name TEXT, last_ms INT, count INT, PRIMARY KEY (channel,name));
        DROP TABLE IF EXISTS rollups; CREATE TABLE rollups (channel TEXT, period TEXT, start_ms INT, field TEXT, count INT, sum REAL, min REAL, max REAL, PRIMARY KEY (channel,period,start_ms,field));
        DROP TABLE IF EXISTS plain; CREATE TABLE plain (ch INT, dev INT, t INT, body TEXT, PRIMARY KEY (ch,dev,t)) WITHOUT ROWID; DROP TABLE IF EXISTS num; CREATE TABLE num (ch INT, dev INT, t INT, n INT, got INT, body TEXT, PRIMARY KEY (ch,dev,t,n)) WITHOUT ROWID`);
      const names = "json_each('[\"temp\",\"hum\",\"co2\",\"door\"]')";
      const f = `INSERT INTO fields SELECT 'room',value,1,1 FROM ${names} WHERE true ON CONFLICT DO UPDATE SET last_ms=excluded.last_ms,count=count+1`, r = ['hour', 'day'].map((x) => `INSERT INTO rollups SELECT 'room','${x}',0,value,1,1,1,1 FROM ${names} WHERE true ON CONFLICT DO UPDATE SET count=count+1,sum=sum+1`);
      for (const q of [f, ...r]) sql.exec(q).toArray();
      w('sample: record', `INSERT INTO records VALUES (NULL,'room',1,1,'a','{}')`); w('sample: field list, 4 fields', f); w('sample: sums, 4 fields', ...r);
      w('ours: record', `INSERT INTO num VALUES (1,1,1,0,1,'{}')`);
      out['key without a number, the same time twice'] = [no(`INSERT INTO plain VALUES (1,0,5,'{}')`), no(`INSERT INTO plain VALUES (1,0,5,'{}')`)];
      const add = `INSERT INTO num SELECT 1,0,5,coalesce(max(n)+1,0),1,'{}' FROM num WHERE ch=1 AND dev=0 AND t=5`;
      out['key with a number, the same time twice'] = [no(add), no(add)]; w('ours: record with the number looked up', add);
      // rows read by an insert that finds its own number, in a table that already holds 20,000 records
      sql.exec(`DELETE FROM num`); sql.exec(`WITH RECURSIVE n(v) AS (SELECT 1 UNION ALL SELECT v+1 FROM n WHERE v<20000) INSERT INTO num SELECT 1,1,v,0,1,'{}' FROM n`);
      const io = (q) => { const c = sql.exec(q); c.toArray(); return `read ${c.rowsRead} written ${c.rowsWritten}`; };
      const sum = (f, t) => `INSERT INTO num SELECT 1,1,${t},${f},1,'{}' FROM num WHERE ch=1 AND dev=1 AND t=${t}`, UP = 'coalesce(max(n)+1,0)', DOWN = 'coalesce(min(n),0)-1';
      const last = (t) => `INSERT INTO num SELECT 1,1,${t},coalesce((SELECT n FROM num WHERE ch=1 AND dev=1 AND t=${t} ORDER BY n LIMIT 1),0)-1,1,'{}'`;
      out.numbers = { 'plain insert, number given': io(`INSERT INTO num VALUES (1,1,30000,0,1,'{}') ON CONFLICT DO NOTHING`), 'the same again (dropped)': io(`INSERT INTO num VALUES (1,1,30000,0,1,'{}') ON CONFLICT DO NOTHING`),
        'max+1, new time': io(sum(UP, 30001)), 'max+1, 1 there': io(sum(UP, 30001)), 'min-1, new time': io(sum(DOWN, 30002)), 'min-1, 1 there': io(sum(DOWN, 30002)) };
      for (let i = 0; i < 50; i++) sql.exec(sum(UP, 30003)).toArray(); out.numbers['max+1, 50 there'] = io(sum(UP, 30003));
      for (let i = 0; i < 50; i++) sql.exec(last(30004)).toArray(); out.numbers['first by order, new time'] = io(last(30005)); out.numbers['first by order, 50 there'] = io(last(30004));
      return Response.json(out);
    }
    if (what === 'functions') { // small data with known answers
      const ask = (q) => { try { return sql.exec(q).toArray()[0].v; } catch (e) { return 'NO: ' + e.message.slice(0, 60); } };
      const five = `(SELECT column1 x FROM (VALUES (1),(2),(3),(4),(100)))`, wind = `(SELECT column1 a FROM (VALUES (350),(10)))`;
      // a door: open from 0 to 60, shut until 300, open until 360 (seconds); a temperature 10 for 50 minutes and 40 for 10
      const door = `(SELECT column1 t,column2 on_ FROM (VALUES (0,1),(60,0),(300,1),(360,0)))`, heat = `(SELECT column1 t,column2 x FROM (VALUES (0,10),(3000,40),(3600,40)))`;
      return Response.json({
        'avg (22)': ask(`SELECT avg(x) v FROM ${five}`), 'median() (3)': ask(`SELECT median(x) v FROM ${five}`), 'percentile() (3)': ask(`SELECT percentile(x,50) v FROM ${five}`), 'stddev()': ask(`SELECT stddev(x) v FROM ${five}`),
        'median by row number (3)': ask(`SELECT avg(x) v FROM (SELECT x,row_number() OVER (ORDER BY x) r,count(*) OVER () c FROM ${five}) WHERE r IN ((c+1)/2,(c+2)/2)`),
        'deviation by avg of squares (39)': ask(`SELECT round(sqrt(avg(x*x)-avg(x)*avg(x)),1) v FROM ${five}`),
        'wind, plain avg (wrong: 180)': ask(`SELECT avg(a) v FROM ${wind}`), 'wind, by sin and cos (0)': ask(`SELECT round(degrees(atan2(avg(sin(radians(a))),avg(cos(radians(a)))))) v FROM ${wind}`),
        'seconds open (120)': ask(`SELECT sum(CASE WHEN on_ THEN n-t ELSE 0 END) v FROM (SELECT t,on_,lead(t) OVER (ORDER BY t) n FROM ${door})`),
        'mean, plain (30)': ask(`SELECT avg(x) v FROM ${heat}`), 'mean weighted by time (15)': ask(`SELECT sum(x*(n-t))*1.0/sum(n-t) v FROM (SELECT t,x,lead(t) OVER (ORDER BY t) n FROM ${heat})`),
      });
    }
    if (what === 'size') return Response.json({ size: sql.databaseSize });
    if (what === 'one') return Response.json(s.one.map((q) => this.run(q)).reduce((a, b) => ({ written: a.written + b.written, read: a.read + b.read })));
    if (what === 'del') return Response.json(this.run(s.del));
    return Response.json(this.run(s.q[what]));
  }
}
export default { fetch(req, env) { const u = new URL(req.url); return env.BOX.get(env.BOX.idFromName(u.searchParams.get('shape'))).fetch(req); } };
