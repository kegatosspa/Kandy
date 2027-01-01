// Devuelve el administrador activo que hace la petición, o null.
export async function getStaff(req, db) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  if (!data?.user) return null;
  const { data: s } = await db.from("staff").select("*").eq("user_id", data.user.id).eq("active", true).maybeSingle();
  return s;
}
