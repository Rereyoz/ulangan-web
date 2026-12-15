import { db, getJSON, setJSON } from "@/lib/store";
import { isTeacher } from "@/lib/auth";
import { keys, parseQuestions, newExamCode, getExam, cleanText } from "@/lib/exam";
import { json, err, body, wrap } from "@/lib/http";

export const GET = wrap(async () => {
  if (!(await isTeacher())) return err("Belum login.", 401);
  const codes = await db().smembers(keys.exams());
  const exams = (await Promise.all(codes.map((c) => getJSON(keys.exam(c))))).filter(Boolean);
  exams.sort((a, b) => b.createdAt - a.createdAt);
  return json({ exams });
});

export const POST = wrap(async (req) => {
  if (!(await isTeacher())) return err("Belum login.", 401);
  const b = await body(req);
  const title = cleanText(b.title, 120);
  const durationMin = Math.min(600, Math.max(1, parseInt(b.durationMin, 10) || 0));
  const maxViolations = Math.min(50, Math.max(0, parseInt(b.maxViolations, 10) || 0));
  if (!title) return err("Judul ujian wajib diisi.");
  const { questions, errors } = parseQuestions(b.questionsText);
  if (errors.length) return err(errors.slice(0, 5).join("\n"));

  let code = b.code ? cleanText(b.code, 12).toUpperCase() : null;
  if (code) {
    const old = await getExam(code);
    if (!old) return err("Ujian tidak ditemukan.", 404);
    const started = (await db().smembers(keys.examSessions(code))).length;
    if (started > 0) return err("Soal tidak bisa diubah karena sudah ada siswa yang mulai.", 409);
  } else {
    do { code = newExamCode(); } while (await getExam(code));
  }
  const exam = {
    code, title, durationMin, maxViolations, questions,
    showScore: !!b.showScore, shuffleQuestions: b.shuffleQuestions !== false, shuffleOptions: b.shuffleOptions !== false,
    active: false, questionsText: String(b.questionsText).slice(0, 200000), createdAt: Date.now(),
  };
  await setJSON(keys.exam(code), exam);
  await db().sadd(keys.exams(), code);
  return json({ exam });
});

// Buka/tutup ujian, atau hapus
export const PATCH = wrap(async (req) => {
  if (!(await isTeacher())) return err("Belum login.", 401);
  const { code, active, remove } = await body(req);
  const exam = await getExam(code);
  if (!exam) return err("Ujian tidak ditemukan.", 404);
  if (remove) {
    await db().del(keys.exam(code));
    await db().srem(keys.exams(), code);
    return json({ ok: true });
  }
  exam.active = !!active;
  await setJSON(keys.exam(code), exam);
  return json({ exam });
});
