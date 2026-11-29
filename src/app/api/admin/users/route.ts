import {
  isAdminRole,
  noStoreJson,
  requireAdminApiAuth,
  verifySameOrigin,
  type AdminRole,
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid payload." }, 400);
  }

  const rec = body as Record<string, unknown>;
  const username = typeof rec.username === "string" ? rec.username : "";
  const displayName = typeof rec.displayName === "string" ? rec.displayName : "";
  const password = typeof rec.password === "string" ? rec.password : "";
  const role: AdminRole = isAdminRole(rec.role) ? rec.role : "operations";

  const created = await createAdminUser({ username, displayName, password, role });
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return noStoreJson({ ok: false, error: "Invalid JSON payload." }, 400);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return noStoreJson({ ok: false, error: "Invalid payload." }, 400);
  }

  const rec = body as Record<string, unknown>;
  const id = typeof rec.id === "string" ? rec.id.trim() : "";
  if (!id) return noStoreJson({ ok: false, error: "id is required." }, 400);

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
