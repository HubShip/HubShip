// One object for one thing. It holds the thing's state and its flow, takes events, and keeps the trace of every run.
// It can run the flow in two ways, to compare them:
//   by 'object'    - the object itself walks through the steps. A wait is a stored row and the object's alarm.
//   by 'workflows' - a Cloudflare Workflows instance walks through the steps (runner.js). The object only starts it and passes events on.
import { DurableObject } from 'cloudflare:workers';
import { RETRY, after, kindOf, ms, nameOf, stepAt } from './flow.js';

// Local only: rows written, per thing and per purpose. Kept in the process, so the object's sleep does not clear it.
const tally = new Map();
export const rowsOf = (name) => tally.get(name) ?? {};

export class Thing extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    for (const table of [
      'kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      'runs (id TEXT PRIMARY KEY, by TEXT NOT NULL, pos TEXT, status TEXT NOT NULL, wait_for TEXT, due INTEGER, tries INTEGER NOT NULL DEFAULT 0)',
      'trace (run TEXT NOT NULL, step TEXT NOT NULL, at INTEGER NOT NULL, what TEXT NOT NULL, PRIMARY KEY (run, step))',
      'outbox (key TEXT PRIMARY KEY, at INTEGER NOT NULL, target TEXT NOT NULL, body TEXT NOT NULL, tries INTEGER NOT NULL)',
    ]) ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS ${table} WITHOUT ROWID`);
  }

  get name() { return this.ctx.id.name; }

  rows(sql, ...args) { return this.ctx.storage.sql.exec(sql, ...args).toArray(); }

  /** Writes, and counts the rows under a purpose: 'run' (where a run is), 'trace', or 'rig' (the test's own fixtures). */
  write(purpose, sql, ...args) {
    const cursor = this.ctx.storage.sql.exec(sql, ...args);
    cursor.toArray();
    this.count(purpose, cursor.rowsWritten);
  }

  count(purpose, n) {
    const t = tally.get(this.name) ?? {};
    t[purpose] = (t[purpose] ?? 0) + n;
    tally.set(this.name, t);
  }

  get(key) {
    const found = this.rows('SELECT value FROM kv WHERE key = ?', key);
    return found.length ? JSON.parse(found[0].value) : undefined;
  }

  put(key, value) {
    this.write('rig', 'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
  }

  // ---- The thing itself. The same for both ways.

  setFlow(flow) { this.put('flow', flow); }
  setState(patch) { this.put('state', { ...this.getState(), ...patch }); }
  getState() { return this.get('state') ?? {}; }
  failNextSends(n) { this.put('failing', n); }

  /** Sends something out. The key names the step that sends, so a second try of the same step is stored once. */
  send(key, target, body) {
    const tries = (this.get(`tries:${key}`) ?? 0) + 1;
    this.put(`tries:${key}`, tries);
    const failing = this.get('failing') ?? 0;
    if (failing > 0) {
      this.put('failing', failing - 1);
      return { ok: false };
    }
    this.write('rig', 'INSERT OR IGNORE INTO outbox (key, at, target, body, tries) VALUES (?, ?, ?, ?, ?)', key, Date.now(), target, JSON.stringify(body), tries);
    return { ok: true };
  }

  /** One line of the trace. Written once per step, however often it is asked for. */
  note(run, step, what) {
    // Never the same time twice, so the lines can be read back in the order they were written.
    this.clock = Math.max(Date.now(), (this.clock ?? 0) + 1);
    this.write('trace', 'INSERT OR IGNORE INTO trace (run, step, at, what) VALUES (?, ?, ?, ?)', run, step, this.clock, what);
  }

  // ---- Events come in here, for both ways.

  async event(by, event) {
    const flow = this.get('flow');
    // 1. Runs that are waiting for this kind of event.
    if (by === 'object') {
      for (const row of this.rows("SELECT id, pos FROM runs WHERE by = 'object' AND status = 'waiting' AND wait_for = ?", event.type)) {
        await this.resume(flow, row, 'event');
      }
    } else {
      for (const row of this.rows("SELECT id FROM runs WHERE by = 'workflows' AND status = 'running'")) {
        try { await (await this.env.FLOW.get(row.id)).sendEvent({ type: event.type, payload: {} }); } catch { /* that run is over */ }
      }
    }
    // 2. A new run, when this event is the flow's trigger.
    //    The event's id is part of the run's id, so the same event arriving twice starts one run.
    if (flow.when !== event.type) return { started: null };
    const id = `${this.name}-${flow.id}-${event.id}`;
    if (by === 'object') {
      if (this.rows('SELECT 1 FROM runs WHERE id = ?', id).length) return { started: null, duplicate: 'the run exists' };
      await this.advance(flow, id, [0]);
    } else {
      try {
        await this.env.FLOW.create({ id, params: { thing: this.name, flow } });
      } catch (e) {
        return { started: null, duplicate: e.message };
      }
      this.write('run', "INSERT OR IGNORE INTO runs (id, by, status) VALUES (?, 'workflows', 'running')", id);
    }
    return { started: id };
  }

  /** The owner stops a run by hand. */
  async cancel(by, id) {
    if (by === 'object') {
      this.write('run', "UPDATE runs SET status = 'stopped', wait_for = NULL, due = NULL WHERE id = ? AND status IN ('waiting', 'retrying')", id);
    } else {
      await (await this.env.FLOW.get(id)).terminate();
      this.write('run', "UPDATE runs SET status = 'stopped' WHERE id = ?", id);
    }
    this.note(id, 'cancel', 'stopped by the owner');
  }

  /** Called by the Workflows instance when it reaches its end. */
  finish(id, status) {
    this.write('run', 'UPDATE runs SET status = ? WHERE id = ? AND status != ?', status, id, status);
  }

  // ---- The 'object' way: the object walks through the steps itself.

  /** Runs steps from "pos" until the flow has to wait, then stores where it is. One row for each pause. */
  async advance(flow, id, pos, tries = 0) {
    while (pos) {
      const step = stepAt(flow, pos);
      const kind = kindOf(step);
      const s = step[kind];
      const name = nameOf(pos, step);
      if (kind === 'wait') {
        return this.save(id, { pos, status: 'waiting', wait_for: s.for ?? null, due: Date.now() + ms(s.limit) });
      }
      if (kind === 'check') {
        const ok = this.getState()[s.state] === s.is;
        this.note(id, name, ok ? 'ok' : 'not so: stopped');
        if (!ok) return this.save(id, { pos, status: 'stopped' });
      }
      if (kind === 'branch') {
        const side = this.getState()[s.state] === s.is ? 'then' : 'else';
        this.note(id, name, side);
        if (s[side].length) { pos = [...pos, side, 0]; continue; }
      }
      if (kind === 'send') {
        if (!this.send(`${id}:${name}`, s.to, s.body).ok) {
          if (tries >= RETRY.limit) {
            this.note(id, name, 'gave up');
            return this.save(id, { pos, status: 'failed' });
          }
          return this.save(id, { pos, status: 'retrying', due: Date.now() + RETRY.delayMs, tries: tries + 1 });
        }
        this.note(id, name, `sent to ${s.to}${tries ? `, after ${tries} more tries` : ''}`);
        tries = 0;
      }
      pos = after(flow, pos);
    }
    return this.save(id, { pos: null, status: 'complete' });
  }

  /** A wait is over, because its event arrived or its time limit passed. */
  async resume(flow, row, why) {
    const pos = JSON.parse(row.pos);
    const step = stepAt(flow, pos);
    const goOn = (why === 'event' ? step.wait.onEvent : step.wait.onLimit) === 'continue';
    this.note(row.id, nameOf(pos, step), `${why === 'event' ? `"${step.wait.for}" arrived` : 'the time limit passed'}: ${goOn ? 'went on' : 'stopped'}`);
    if (goOn) await this.advance(flow, row.id, after(flow, pos));
    else await this.save(row.id, { pos, status: 'stopped' });
  }

  async save(id, { pos, status, wait_for = null, due = null, tries = 0 }) {
    this.write(
      'run',
      `INSERT INTO runs (id, by, pos, status, wait_for, due, tries) VALUES (?, 'object', ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET pos = excluded.pos, status = excluded.status, wait_for = excluded.wait_for, due = excluded.due, tries = excluded.tries`,
      id, JSON.stringify(pos), status, wait_for, due, tries,
    );
    if (due !== null) await this.arm();
  }

  /** An object has one alarm. It is kept at the earliest time that any run is waiting for. */
  async arm() {
    const [{ next }] = this.rows("SELECT MIN(due) AS next FROM runs WHERE by = 'object' AND status IN ('waiting', 'retrying')");
    if (next === null || next === (await this.ctx.storage.getAlarm())) return;
    await this.ctx.storage.setAlarm(next);
    this.count('alarm', 1); // billed as one row written
  }

  async alarm() {
    const flow = this.get('flow');
    const due = this.rows("SELECT id, pos, status, tries FROM runs WHERE by = 'object' AND status IN ('waiting', 'retrying') AND due <= ?", Date.now());
    for (const row of due) {
      if (row.status === 'waiting') await this.resume(flow, row, 'limit');
      else await this.advance(flow, row.id, JSON.parse(row.pos), row.tries);
    }
    await this.arm();
  }

  // ---- For the check.

  async report() {
    // Ask the Workflows engine first, and read the rows after: an instance may finish while it is being asked.
    const engine = new Map();
    for (const { id } of this.rows("SELECT id FROM runs WHERE by = 'workflows'")) {
      try { engine.set(id, (await (await this.env.FLOW.get(id)).status()).status); } catch (e) { engine.set(id, `unknown: ${e.message}`); }
    }
    const runs = this.rows('SELECT id, by, pos, status, wait_for, tries FROM runs');
    for (const run of runs) if (engine.has(run.id)) run.engine = engine.get(run.id);
    return {
      runs,
      outbox: this.rows('SELECT target, body, tries FROM outbox ORDER BY at'),
      trace: this.rows('SELECT run, step, what FROM trace ORDER BY at'),
    };
  }
}
