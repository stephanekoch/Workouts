// GET /api/auto-sync                 → today + yesterday, all sources (crons use this)
// GET /api/auto-sync?date=YYYY-MM-DD  → one date
// GET /api/auto-sync?light=1          → app open: today only
// GET /api/auto-sync?history=workouts&from=YYYY-MM-DD → one-off: workout minutes/calories for past days
// Add &debug=1 to see the raw provider payloads.
import { londonDate, isRecentDate, applyAuto } from './_lib/core.js';
import { runSync } from './_lib/run.js';
import { fetchWorkoutHistory } from './_lib/google.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};
  const raw = q.debug === '1' ? {} : null;
  try {
    let dates, opts = { raw };
    if (q.history === 'workouts') {
      const to = londonDate(0), from = q.from || to.slice(0, 4) + '-01-01';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !isRecentDate(from, 800)) return res.status(400).json({ ok: false, error: 'from must be a date within the last two years' });
      const days = await fetchWorkoutHistory(from, to, raw);
      const list = Object.keys(days).sort(); let wrote = 0;
      for (let i = 0; i < list.length; i += 6) {
        const batch = list.slice(i, i + 6);
        const rs = await Promise.all(batch.map(d => applyAuto(d, { workout_minutes: days[d].workout_minutes, workout_kcal: days[d].workout_kcal })));
        wrote += rs.filter(r => r.wrote).length;
      }
      return res.status(200).json({ ok: true, from, to, workoutDays: list.length, wrote, ...(raw ? { raw } : {}) });
    }
    if (q.date) {
      if (!isRecentDate(q.date, 365)) return res.status(400).json({ ok: false, error: 'date must be within the last year' });
      dates = [q.date];
    } else if (q.light === '1') {
      dates = [londonDate(0)];
    } else {
      dates = [londonDate(-1), londonDate(0)];
    }
    const out = await runSync(dates, opts);
    return res.status(200).json({ ok: true, ...out, ...(raw ? { raw } : {}) });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e.message || e), ...(raw ? { raw } : {}) });
  }
}
