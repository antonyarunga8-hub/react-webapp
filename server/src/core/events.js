import { db, tx, json } from './db.js';
import { log } from './log.js';

/** Append-only record of who did what. Call inside the same transaction as the change. */
export const audit = (d, ctx, action, entity, entityId, detail = {}) =>
  d.insert('audit_logs', { actor_id: ctx?.user?.id ?? null, action, entity, entity_id: entityId == null ? null : String(entityId), detail: json(detail), ip: ctx?.ip ?? null });

export const enqueue = (d, kind, payload = {}, { runAt = new Date(), uniqueKey = null, maxAttempts = 6 } = {}) =>
  d.one('insert into jobs(kind,payload,run_at,unique_key,max_attempts) values ($1,$2,$3,$4,$5) on conflict (unique_key) do nothing returning id', [kind, JSON.stringify(payload), runAt, uniqueKey, maxAttempts]);

/** Transactional outbox: the event and its dispatch job commit together with the business change. */
export async function emit(d, name, payload) {
  const e = await d.insert('events', { name, payload });
  await enqueue(d, 'dispatch_event', { eventId: e.id }, { uniqueKey: `event:${e.id}` });
  return e;
}

const handlers = new Map(), schedules = [];
export const onJob = (kind, fn) => handlers.set(kind, fn);
export const every = (minutes, kind) => schedules.push({ minutes, kind });
export class PermanentError extends Error {}

export async function runDueJobs(limit = 50) {
  let ran = 0;
  while (ran < limit) {
    const job = await db.one(`update jobs set status='running', locked_at=now(), attempts=attempts+1 where id = (
      select id from jobs where (status='queued' and run_at <= now()) or (status='running' and locked_at < now() - interval '10 minutes')
      order by run_at for update skip locked limit 1) returning *`);
    if (!job) break;
    ran++;
    try {
      const fn = handlers.get(job.kind);
      if (!fn) throw new PermanentError(`No handler for ${job.kind}`);
      await fn(job.payload, job);
      await db.query(`update jobs set status='done', finished_at=now(), last_error=null where id=$1`, [job.id]);
    } catch (e) {
      const dead = e instanceof PermanentError || job.attempts >= job.max_attempts;
      log.warn({ job: job.kind, id: job.id, attempt: job.attempts, dead, err: e.message }, 'job failed');
      await db.query(`update jobs set status=$2, last_error=$3, run_at=now() + make_interval(secs => $4), finished_at=case when $2='failed' then now() end where id=$1`,
        [job.id, dead ? 'failed' : 'queued', String(e.message).slice(0, 1000), Math.min(3600, 15 * 2 ** job.attempts)]);
    }
  }
  return ran;
}

export async function enqueueSchedules(now = Date.now()) {
  for (const s of schedules) await enqueue(db, s.kind, {}, { uniqueKey: `${s.kind}:${Math.floor(now / (s.minutes * 60000))}` });
}

export function startWorker() {
  let stopped = false, timer;
  const tick = async () => {
    try { await enqueueSchedules(); await runDueJobs(); } catch (e) { log.error({ err: e.message }, 'worker tick failed'); }
    if (!stopped) timer = setTimeout(tick, 5000);
  };
  tick();
  return () => { stopped = true; clearTimeout(timer); };
}
export { tx };
