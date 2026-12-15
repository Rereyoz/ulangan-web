// Penyimpanan data: Upstash Redis (produksi) atau memori (hanya untuk uji lokal).
import { Redis } from "@upstash/redis";

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

function memoryStore() {
  const g = globalThis;
  if (!g.__memdb) g.__memdb = new Map();
  const db = g.__memdb;
  return {
    async get(k) { return db.has(k) ? db.get(k) : null; },
    async set(k, v, opts) {
      if (opts?.nx && db.has(k)) return null;
      db.set(k, String(v));
      return "OK";
    },
    async del(...ks) { ks.forEach((k) => db.delete(k)); return ks.length; },
    async hset(k, obj) { const h = db.get(k) || {}; Object.assign(h, Object.fromEntries(Object.entries(obj).map(([a, b]) => [a, String(b)]))); db.set(k, h); return 1; },
    async hgetall(k) { const h = db.get(k); return h && Object.keys(h).length ? { ...h } : null; },
    async rpush(k, ...vs) { const l = db.get(k) || []; l.push(...vs.map(String)); db.set(k, l); return l.length; },
    async lrange(k, a, b) { const l = db.get(k) || []; return l.slice(a, b === -1 ? undefined : b + 1); },
    async llen(k) { return (db.get(k) || []).length; },
    async sadd(k, ...vs) { const s = db.get(k) || new Set(); vs.forEach((v) => s.add(String(v))); db.set(k, s); return 1; },
    async srem(k, ...vs) { const s = db.get(k); if (s) vs.forEach((v) => s.delete(String(v))); return 1; },
    async smembers(k) { return [...(db.get(k) || [])]; },
  };
}

let client;
export function db() {
  if (client) return client;
  if (url && token) {
    client = new Redis({ url, token, automaticDeserialization: false });
  } else {
    if (process.env.VERCEL) {
      throw new Error("Database belum terhubung. Tambahkan Upstash Redis di Vercel (Storage) lalu redeploy.");
    }
    console.warn("[ulangan] Tanpa Redis: memakai memori (data hilang saat server restart).");
    client = memoryStore();
  }
  return client;
}

export async function getJSON(key) {
  const v = await db().get(key);
  return v ? JSON.parse(v) : null;
}
export async function setJSON(key, value, opts) {
  return db().set(key, JSON.stringify(value), opts);
}
