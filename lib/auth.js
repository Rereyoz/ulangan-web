import crypto from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "guru_auth";
const TTL_MS = 12 * 60 * 60 * 1000;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    if (process.env.VERCEL) throw new Error("SESSION_SECRET belum diatur.");
    return "dev-secret-lokal-jangan-dipakai-di-produksi";
  }
  return s;
}

function sign(payload) {
  return crypto.createHmac("sha256", secret()).update(payload).digest("hex");
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function checkPassword(pw) {
  const expected = process.env.TEACHER_PASSWORD || (process.env.VERCEL ? null : "guru123");
  if (!expected) return false;
  return safeEqual(pw || "", expected);
}

export async function setTeacherCookie() {
  const exp = String(Date.now() + TTL_MS);
  const store = await cookies();
  store.set(COOKIE, `${exp}.${sign("guru:" + exp)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: TTL_MS / 1000,
  });
}

export async function clearTeacherCookie() {
  (await cookies()).delete(COOKIE);
}

export async function isTeacher() {
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, sign("guru:" + exp));
}

export function randomToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString("base64url");
}
