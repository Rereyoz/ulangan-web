import { cookies } from "next/headers";
import { STUDENT_COOKIE, getSession, enforceDeadline } from "./exam";

export async function currentSession() {
  const token = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return { token: null, sess: null };
  let sess = await getSession(token);
  sess = await enforceDeadline(token, sess);
  return { token, sess };
}
