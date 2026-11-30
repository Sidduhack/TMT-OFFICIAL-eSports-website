import { getEnv } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { canReadFile } from "@/lib/files";

export async function GET(_request: Request, context: { params: Promise<{ key: string[] }> }) {
  const { key } = await context.params;
  const path = key.join("/");

  if (!path || path.includes("..") || path.length > 300) {
    return new Response("Not found", { status: 404 });
  }

  const user = await getSessionUser();
  const allowed = await canReadFile(path, user ? { id: user.id, role: user.role } : null);
  if (!allowed) return new Response("Forbidden", { status: 403 });

  const env = await getEnv();
  if (!env.FILES) return new Response("Storage unavailable", { status: 503 });

  const object = await env.FILES.get(path);
  if (!object) return new Response("Not found", { status: 404 });

  const isPrivate = path.startsWith("payments/") || path.startsWith("results/");
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "Cache-Control": isPrivate ? "private, no-store" : "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
