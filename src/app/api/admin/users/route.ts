import {
  isAdminRole,
  noStoreJson,
  readJsonBodyWithLimit,
  requireAdminApiAuth,
  verifySameOrigin,
} from "@/lib/adminAuth";
import {
  createAdminUser,
  deleteAdminUser,
  listAdminUsers,
  updateAdminUser,
} from "@/lib/adminUsersStorage";
import { recordAdminActivity } from "@/lib/orderStorage";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApiAuth("users:manage");
  if (!auth.ok) return auth.response;

  const users = await listAdminUsers();
  const envAdminUsername = (process.env.ADMIN_USERNAME || "admin").trim() || "admin";
  return noStoreJson(
    {
      ok: true,
      envBootstrapAdmin: {
        username: envAdminUsername,
        role: "super_admin",
      },
      users,
    },
    200
  );
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("users:manage");
  if (!auth.ok) return auth.response;

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;

  const username = typeof rec.username === "string" ? rec.username : "";
  const displayName = typeof rec.displayName === "string" ? rec.displayName : "";
  const password = typeof rec.password === "string" ? rec.password : "";
  if (!isAdminRole(rec.role)) {
    return noStoreJson({ ok: false, error: "Valid admin role is required." }, 400);
  }

  const created = await createAdminUser({
    username,
    displayName,
    password,
    role: rec.role,
  });
  if (!created.ok) {
    return noStoreJson({ ok: false, error: created.error }, created.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "admin_user.created",
    targetType: "admin_user",
    targetId: created.user.username,
    details: { role: created.user.role },
  });

  return noStoreJson({ ok: true, user: created.user }, 201);
}

export async function PATCH(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("users:manage");
  if (!auth.ok) return auth.response;

  const bodyRes = await readJsonBodyWithLimit(req, 16_384);
  if (!bodyRes.ok) return bodyRes.response;
  const rec = bodyRes.data;

  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  if (!id) return noStoreJson({ ok: false, error: "id is required." }, 400);

  if (rec.role !== undefined && !isAdminRole(rec.role)) {
    return noStoreJson({ ok: false, error: "Invalid admin role." }, 400);
  }

  const existingUsers = await listAdminUsers();
  const targetUser = existingUsers.find((u) => u.id === id);
  if (
    targetUser &&
    targetUser.username.toLowerCase() === auth.username.toLowerCase()
  ) {
    if (rec.active === false || (rec.role !== undefined && rec.role !== "super_admin")) {
      return noStoreJson(
        { ok: false, error: "You cannot deactivate or demote your own active super_admin account." },
        400
      );
    }
  }

  const updated = await updateAdminUser({
    id,
    role: isAdminRole(rec.role) ? rec.role : undefined,
    active: typeof rec.active === "boolean" ? rec.active : undefined,
    displayName: typeof rec.displayName === "string" ? rec.displayName : undefined,
    password: typeof rec.password === "string" ? rec.password : undefined,
  });
  if (!updated.ok) {
    return noStoreJson({ ok: false, error: updated.error }, updated.status);
  }

  await recordAdminActivity({
    actor: auth.username,
    action: "admin_user.updated",
    targetType: "admin_user",
    targetId: updated.user.username,
    details: { role: updated.user.role, active: updated.user.active },
  });

  return noStoreJson({ ok: true, user: updated.user }, 200);
}

export async function DELETE(req: Request) {
  if (!verifySameOrigin(req)) {
    return noStoreJson({ ok: false, error: "Invalid request origin." }, 403);
  }

  const auth = await requireAdminApiAuth("users:manage");
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) return noStoreJson({ ok: false, error: "id is required." }, 400);

  const existingUsers = await listAdminUsers();
  const targetUser = existingUsers.find((u) => u.id === id);
  if (
    targetUser &&
    targetUser.username.toLowerCase() === auth.username.toLowerCase()
  ) {
    return noStoreJson(
      { ok: false, error: "You cannot delete your own active admin account." },
      400
    );
  }

  const res = await deleteAdminUser(id);
  if (!res.ok) return noStoreJson({ ok: false, error: res.error }, res.status);

  await recordAdminActivity({
    actor: auth.username,
    action: "admin_user.deleted",
    targetType: "admin_user",
    targetId: id,
  });

  return noStoreJson({ ok: true }, 200);
}
