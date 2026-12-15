import { db } from "@/lib/store";
import { isTeacher } from "@/lib/auth";
import { keys, getExam, getSession, getAnswers, getViolations, enforceDeadline, finalize } from "@/lib/exam";
import { json, err, body, wrap } from "@/lib/http";

export const GET = wrap(async (req) => {
  if (!(await isTeacher())) return err("Belum login.", 401);
  const code = new URL(req.url).searchParams.get("code");
  const exam = await getExam(code);
  if (!exam) return err("Ujian tidak ditemukan.", 404);
  const tokens = await db().smembers(keys.examSessions(code));
  const rows = await Promise.all(tokens.map(async (t) => {
    let s = await getSession(t);
    if (!s) return null;
    s = await enforceDeadline(t, s);
    const [answers, violations, hb] = await Promise.all([getAnswers(t), getViolations(t), db().hgetall(keys.heartbeat(t))]);
    return {
      token: t, name: s.name, nis: s.nis, status: s.status, startedAt: s.startedAt, submittedAt: s.submittedAt,
      score: s.score, correct: s.correct, total: s.total, reason: s.reason, answered: Object.keys(answers).length,
      violations, lastSeen: hb?.lastSeen ? Number(hb.lastSeen) : null, ip: s.ip, ua: s.ua,
    };
  }));
  return json({ exam: { code: exam.code, title: exam.title, total: exam.questions.length, maxViolations: exam.maxViolations }, rows: rows.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)) });
});

// Reset siswa (boleh ulang) atau paksa kumpulkan
export const POST = wrap(async (req) => {
  if (!(await isTeacher())) return err("Belum login.", 401);
  const { token, action } = await body(req);
  const s = await getSession(token);
  if (!s) return err("Sesi tidak ditemukan.", 404);
  if (action === "force") {
    await finalize(token, "Dikumpulkan paksa oleh guru");
    return json({ ok: true });
  }
  if (action === "reset") {
    await db().del(keys.session(token), keys.answers(token), keys.violations(token), keys.heartbeat(token), keys.done(token), keys.nisLock(s.code, s.nis.toLowerCase()));
    await db().srem(keys.examSessions(s.code), token);
    return json({ ok: true });
  }
  return err("Aksi tidak dikenal.");
});
