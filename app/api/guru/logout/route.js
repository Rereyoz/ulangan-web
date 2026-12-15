import { clearTeacherCookie } from "@/lib/auth";
import { json, wrap } from "@/lib/http";
export const POST = wrap(async () => { await clearTeacherCookie(); return json({ ok: true }); });
