import { db } from "@/lib/store";
import { keys } from "@/lib/exam";
import { currentSession } from "@/lib/student";
import { json, err, body, wrap } from "@/lib/http";

export const POST = wrap(async (req) => {
  const { qid, choice, clientId } = await body(req);
  const { token, sess } = await currentSession();
  if (!sess) return err("Sesi tidak ditemukan.", 401);
  if (sess.status !== "active") return err("Ujian sudah dikumpulkan.", 409);
  if (Date.now() > sess.deadline + 5000) return err("Waktu habis.", 409);
  const hb = (await db().hgetall(keys.heartbeat(token))) || {};
  if (hb.clientId && clientId !== hb.clientId) return err("Ujian sedang dibuka di tab lain.", 423);
  const order = sess.optOrder[qid];
  if (!order || !Number.isInteger(choice) || choice < 0 || choice >= order.length) return err("Jawaban tidak valid.");
  await db().hset(keys.answers(token), { [qid]: order[choice] });
  return json({ ok: true });
});
