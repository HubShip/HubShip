// The 'workflows' way: one Cloudflare Workflows class that runs any flow.
// It reads the same settings as the object does, and turns each part into a step of the Workflows engine.
import { WorkflowEntrypoint } from 'cloudflare:workers';
import { RETRY, kindOf, ms } from './flow.js';

// Local only: the steps each instance has reached, to count them. The engine runs "run" again from the top after
// every wait, so a plain counter would count the same step several times. A set of names does not.
const reached = new Map();
export const stepsOf = (id) => [...(reached.get(id) ?? [])];

export class FlowRunner extends WorkflowEntrypoint {
  async run(event, step) {
    const { thing, flow } = event.payload;
    const on = { step, id: event.instanceId, thing: this.env.THING.getByName(thing) };
    const outcome = await this.steps(flow.steps, [], on);
    // Outside a step on purpose: the object stores it once, however often this line runs.
    await on.thing.finish(on.id, outcome);
    return outcome;
  }

  /** Runs one list of steps. Returns 'complete', or 'stopped' when a wait or a check says so. */
  async steps(list, at, on) {
    const { step, id, thing } = on;
    for (const [i, one] of list.entries()) {
      const kind = kindOf(one);
      const s = one[kind];
      const name = `${[...at, i].join('.')}:${kind}`;
      if (!reached.has(id)) reached.set(id, new Set());
      reached.get(id).add(name);

      if (kind === 'wait') {
        const limit = `${ms(s.limit) / 1000} seconds`;
        let arrived = false;
        if (s.for) {
          try { await step.waitForEvent(name, { type: s.for, timeout: limit }); arrived = true; } catch { /* the time limit passed */ }
        } else {
          await step.sleep(name, limit);
        }
        const goOn = (arrived ? s.onEvent : s.onLimit) === 'continue';
        await thing.note(id, name, `${arrived ? `"${s.for}" arrived` : 'the time limit passed'}: ${goOn ? 'went on' : 'stopped'}`);
        if (!goOn) return 'stopped';
      }
      if (kind === 'check') {
        const ok = await step.do(name, async () => (await thing.getState())[s.state] === s.is);
        await thing.note(id, name, ok ? 'ok' : 'not so: stopped');
        if (!ok) return 'stopped';
      }
      if (kind === 'branch') {
        const side = await step.do(name, async () => ((await thing.getState())[s.state] === s.is ? 'then' : 'else'));
        await thing.note(id, name, side);
        const inner = await this.steps(s[side], [...at, i, side], on);
        if (inner !== 'complete') return inner;
      }
      if (kind === 'send') {
        await step.do(name, { retries: { limit: RETRY.limit, delay: RETRY.delayMs, backoff: 'constant' } }, async () => {
          if (!(await thing.send(`${id}:${name}`, s.to, s.body)).ok) throw new Error('send failed');
        });
        await thing.note(id, name, `sent to ${s.to}`);
      }
    }
    return 'complete';
  }
}
