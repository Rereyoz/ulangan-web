import crypto from "node:crypto";
import { db, getJSON, setJSON } from "./store";

export const STUDENT_COOKIE = "ujian_token";

// Format soal:
// 1. Teks soal (boleh beberapa baris)
// A. pilihan
// *B. pilihan benar (tanda * di depan)
export function parseQuestions(text) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  const questions = [];
  let cur = null;
  const errors = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const q = line.match(/^(\d+)[.)]\s*(.+)$/);
    const o = line.match(/^(\*)?\s*([A-Ha-h])[.)]\s*(.+)$/);
    if (q && !o) {
      cur = { id: "q" + (questions.length + 1), text: q[2], options: [], answer: -1 };
      questions.push(cur);
    } else if (o && cur) {
      if (o[1]) cur.answer = cur.options.length;
      cur.options.push(o[3]);
    } else if (cur && cur.options.length === 0) {
      cur.text += "\n" + line;
    } else {
      errors.push(`Baris tidak dikenali: "${line.slice(0, 60)}"`);
    }
  }
  questions.forEach((q, i) => {
    if (q.options.length < 2) errors.push(`Soal ${i + 1}: minimal 2 pilihan.`);
    if (q.answer < 0) errors.push(`Soal ${i + 1}: belum ada jawaban benar (beri tanda * di depan pilihan).`);
  });
  if (!questions.length) errors.push("Belum ada soal.");
  return { questions, errors };
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newExamCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[crypto.randomInt(chars.length)];
  return s;
}

export const keys = {
  exam: (code) => `exam:${code}`,
  exams: () => "exams",
  examSessions: (code) => `exam:${code}:sessions`,
  nisLock: (code, nis) => `exam:${code}:nis:${nis}`,
  session: (t) => `sess:${t}`,
  answers: (t) => `sess:${t}:ans`,
  violations: (t) => `sess:${t}:viol`,
  heartbeat: (t) => `sess:${t}:hb`,
  done: (t) => `sess:${t}:done`,
};

export const getExam = (code) => getJSON(keys.exam(code));
export const getSession = (t) => getJSON(keys.session(t));

export async function getAnswers(t) {
  const h = (await db().hgetall(keys.answers(t))) || {};
  const out = {};
  for (const [k, v] of Object.entries(h)) out[k] = Number(v);
  return out;
}

export async function getViolations(t) {
  const list = await db().lrange(keys.violations(t), 0, -1);
  return list.map((s) => (typeof s === "string" ? JSON.parse(s) : s));
}

// Tutup sesi dan nilai di server. Aman dipanggil berkali-kali (hanya yang pertama berlaku).
export async function finalize(token, reason) {
  const sess = await getSession(token);
  if (!sess) return null;
  if (sess.status === "submitted") return sess;
  const won = await db().set(keys.done(token), "1", { nx: true });
  if (!won) {
    // Sesi sedang/selesai dikumpulkan oleh permintaan lain.
    await new Promise((r) => setTimeout(r, 300));
    return getSession(token);
  }
  const exam = await getExam(sess.code);
  const answers = await getAnswers(token);
  let correct = 0;
  for (const q of exam?.questions || []) if (answers[q.id] === q.answer) correct++;
  const total = exam?.questions.length || 0;
  const updated = {
    ...sess,
    status: "submitted",
    submittedAt: Date.now(),
    reason,
    correct,
    total,
    score: total ? Math.round((correct / total) * 1000) / 10 : 0,
  };
  await setJSON(keys.session(token), updated);
  return updated;
}

// Jika waktu habis, kumpulkan otomatis.
export async function enforceDeadline(token, sess) {
  if (sess && sess.status === "active" && Date.now() > sess.deadline + 5000) {
    return finalize(token, "Waktu habis");
  }
  return sess;
}

export function clientView(exam, sess) {
  // Hanya data yang aman dikirim ke siswa: TANPA kunci jawaban.
  const byId = Object.fromEntries(exam.questions.map((q) => [q.id, q]));
  return sess.qOrder.map((id) => ({
    id,
    text: byId[id].text,
    options: sess.optOrder[id].map((orig) => byId[id].options[orig]),
  }));
}

export function cleanText(s, max = 80) {
  return String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
}
