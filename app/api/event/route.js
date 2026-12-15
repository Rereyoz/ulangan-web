import { db } from "@/lib/store";
import { keys, getExam, finalize } from "@/lib/exam";
import { currentSession } from "@/lib/student";
import { json, err, body, wrap } from "@/lib/http";

const TYPES = {
  tab_hidden: "Pindah tab / aplikasi / layar dimatikan",
  blur: "Jendela ujian kehilangan fokus",
  fullscreen_exit: "Keluar dari layar penuh",
  devtools: "Membuka DevTools / inspect",
  copy: "Mencoba menyalin / menempel teks",
  shortcut: "Menekan tombol pintas terlarang",
  print: "Mencoba print / screenshot",
  resize: "Ukuran jendela diperkecil (split screen)",
};

// Heartbeat (type kosong) dan laporan pelanggaran.
export const POST = wrap(async (req) => {
  const { type, detail, clientId } = await body(req);
  const { token, sess } = await currentSession();
  if (!sess) return err("Sesi tidak ditemukan.", 401);
  const exam = await getExam(sess.code);
  const out = (s, v) => json({ status: s.status, violations: v, maxViolations: exam?.maxViolations, deadline: s.deadline, serverNow: Date.now(), reason: s.reason, result: s.status === "submitted" && exam?.showScore ? { score: s.score, correct: s.correct, total: s.total } : null });

  if (sess.status !== "active") return out(sess, await db().llen(keys.violations(token)));

  const hb = (await db().hgetall(keys.heartbeat(token))) || {};
  if (hb.clientId && clientId !== hb.clientId) return err("Ujian sedang dibuka di tab lain.", 423);
  await db().hset(keys.heartbeat(token), { clientId: String(clientId || ""), lastSeen: Date.now() });

  let count;
  if (type && TYPES[type]) {
    count = await db().rpush(keys.violations(token), JSON.stringify({ t: Date.now(), type, detail: TYPES[type] + (detail ? ` (${String(detail).slice(0, 80)})` : "") }));
  } else {
    count = await db().llen(keys.violations(token));
  }
  if (exam?.maxViolations > 0 && count >= exam.maxViolations) {
    const done = await finalize(token, `Otomatis dikumpulkan: ${count} pelanggaran`);
    return out(done, count);
  }
  return out(sess, count);
});
