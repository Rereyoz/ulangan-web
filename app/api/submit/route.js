import { getExam, finalize } from "@/lib/exam";
import { currentSession } from "@/lib/student";
import { json, err, wrap } from "@/lib/http";

export const POST = wrap(async () => {
  const { token, sess } = await currentSession();
  if (!sess) return err("Sesi tidak ditemukan.", 401);
  const done = await finalize(token, sess.status === "submitted" ? sess.reason : "Dikumpulkan siswa");
  const exam = await getExam(done.code);
  return json({ status: done.status, reason: done.reason, result: exam?.showScore ? { score: done.score, correct: done.correct, total: done.total } : null });
});
