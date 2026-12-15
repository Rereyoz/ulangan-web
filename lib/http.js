import { NextResponse } from "next/server";
export const json = (data, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const err = (message, status = 400) => json({ error: message }, status);
export async function body(req) {
  try { return await req.json(); } catch { return {}; }
}
export function wrap(fn) {
  return async (req, ctx) => {
    try { return await fn(req, ctx); }
    catch (e) { console.error(e); return err(e.message || "Terjadi kesalahan server.", 500); }
  };
}
