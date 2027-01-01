// The shape of an Object's data, as steps that are only ever added to. A step never removes or renames what
// an older version reads: after a roll-back, the version before must still run on the data the newer one left.
export async function shape(ctx, steps) {
  const sql = ctx.storage.sql;
  sql.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const at = schemaOf(sql);
  if (at >= steps.length) return null; // also true when an older version runs on newer data
  // Where the data stood before the change, so that it can be put back to this moment.
  let bookmark = null;
  if (at > 0) { try { bookmark = await ctx.storage.getCurrentBookmark(); } catch { /* not everywhere */ } }
  ctx.storage.transactionSync(() => {
    for (let i = at; i < steps.length; i++) steps[i](sql);
    sql.exec("INSERT INTO meta (key, value) VALUES ('schema', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", String(steps.length));
  });
  return { from: at, to: steps.length, bookmark };
}
export const schemaOf = (sql) => Number(sql.exec("SELECT value FROM meta WHERE key = 'schema'").toArray()[0]?.value ?? 0);

/** A file is too long to be spread into one call. */
function text64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
/** Rows for an export: bytes become text, so that a row is one line of JSON. */
export const outRow = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v instanceof ArrayBuffer ? { $bytes: text64(new Uint8Array(v)) } : v]));
export const inValue = (v) => (v && typeof v === 'object' && typeof v.$bytes === 'string' ? Uint8Array.from(atob(v.$bytes), (c) => c.charCodeAt(0)) : v);
