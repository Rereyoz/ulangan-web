import { db } from "@/lib/store";
import { getExam, getAnswers, keys, clientView } from "@/lib/exam";
import { currentSession } from "@/lib/student";
import { json, err, body, wrap } from "@/lib/http";

// Mengambil soal (tanpa kunci) dan mengklaim sesi untuk tab ini.
export const POST = wrap(async (req) => {
  const { clientId } = await body(req);
  const { token, sess } = await currentSession();
  if (!sess) return err("Sesi ujian tidak ditemukan. Silakan masuk lagi.", 401);
  const exam = await getExam(sess.code);
  if (!exam) return err("Ujian sudah dihapus.", 404);

  const base = { name: sess.name, nis: sess.nis, title: exam.title, status: sess.status, maxViolations: exam.maxViolations, serverNow: Date.now(), deadline: sess.deadline };
  if (sess.status === "submitted") {
    return json({ ...base, result: exam.showScore ? { score: sess.score, correct: sess.correct, total: sess.total } : null, reason: sess.reason });
  }

  // Satu tab aktif: jika tab/perangkat lain masih aktif dalam 25 detik terakhir, catat pelanggaran.
  const hb = (await db().hgetall(keys.heartbeat(token))) || {};
  if (clientId && hb.clientId && hb.clientId !== clientId && Date.now() - Number(hb.lastSeen || 0) < 25000) {
    await db().rpush(keys.violations(token), JSON.stringify({ t: Date.now(), type: "multi_tab", detail: "Ujian dibuka di tab/jendela lain" }));
  }
  await db().hset(keys.heartbeat(token), { clientId: String(clientId || ""), lastSeen: Date.now() });

  const answersOrig = await getAnswers(token);
  const answers = {};
  for (const [qid, orig] of Object.entries(answersOrig)) {
    const disp = sess.optOrder[qid]?.indexOf(orig);
    if (disp >= 0) answers[qid] = disp;
  }
  const violations = await db().llen(keys.violations(token));
  return json({ ...base, questions: clientView(exam, sess), answers, violations });
});
