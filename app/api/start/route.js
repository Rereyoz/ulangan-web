import { cookies } from "next/headers";
import { db, setJSON } from "@/lib/store";
import { STUDENT_COOKIE, getExam, getSession, keys, shuffle, cleanText } from "@/lib/exam";
import { randomToken } from "@/lib/auth";
import { json, err, body, wrap } from "@/lib/http";

export const POST = wrap(async (req) => {
  const b = await body(req);
  const code = cleanText(b.code, 12).toUpperCase();
  const name = cleanText(b.name, 60);
  const nis = cleanText(b.nis, 30).replace(/\s+/g, "");
  if (!code || !name || !nis) return err("Kode ujian, nama, dan NIS wajib diisi.");

  const exam = await getExam(code);
  if (!exam) return err("Kode ujian tidak ditemukan.", 404);
  if (!exam.active) return err("Ujian ini belum dibuka atau sudah ditutup oleh guru.", 403);

  const store = await cookies();
  const lockKey = keys.nisLock(code, nis.toLowerCase());
  const existing = await db().get(lockKey);
  if (existing) {
    const mine = store.get(STUDENT_COOKIE)?.value;
    const sess = await getSession(existing);
    if (mine === existing && sess) return json({ ok: true, resumed: true });
    if (sess?.status === "submitted") return err("NIS ini sudah mengumpulkan ujian.", 409);
    return err("NIS ini sudah memulai ujian di perangkat/browser lain. Minta guru untuk me-reset jika memang perlu.", 409);
  }

  const token = randomToken();
  const won = await db().set(lockKey, token, { nx: true });
  if (!won) return err("NIS ini sedang dipakai. Coba lagi atau hubungi guru.", 409);

  const now = Date.now();
  const qOrder = exam.shuffleQuestions === false ? exam.questions.map((q) => q.id) : shuffle(exam.questions.map((q) => q.id));
  const optOrder = {};
  for (const q of exam.questions) {
    const idx = q.options.map((_, i) => i);
    optOrder[q.id] = exam.shuffleOptions === false ? idx : shuffle(idx);
  }
  const sess = {
    token, code, name, nis, status: "active", startedAt: now,
    deadline: now + exam.durationMin * 60 * 1000, qOrder, optOrder,
    ua: cleanText(req.headers.get("user-agent"), 200),
    ip: cleanText((req.headers.get("x-forwarded-for") || "").split(",")[0], 60),
  };
  await setJSON(keys.session(token), sess);
  await db().sadd(keys.examSessions(code), token);

  store.set(STUDENT_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/",
    maxAge: (exam.durationMin + 60) * 60,
  });
  return json({ ok: true });
});
