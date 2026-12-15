import { checkPassword, setTeacherCookie } from "@/lib/auth";
import { json, err, body, wrap } from "@/lib/http";

export const POST = wrap(async (req) => {
  const { password } = await body(req);
  await new Promise((r) => setTimeout(r, 400)); // perlambat tebak-tebakan password
  if (!checkPassword(password)) return err("Password salah.", 401);
  await setTeacherCookie();
  return json({ ok: true });
});
