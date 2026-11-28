import { execute, newId, nowIso } from "./db";

export type NotificationType = "info" | "success" | "warning" | "error";

export async function notifyUser(input: {
  userId: string;
  title: string;
  body?: string;
  type?: NotificationType;
  link?: string | null;
}): Promise<void> {
  await execute(
    `INSERT INTO notifications (id, user_id, title, body, type, link, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
    newId(),
    input.userId,
    input.title.slice(0, 160),
    (input.body ?? "").slice(0, 1000),
    input.type ?? "info",
    input.link ?? null,
    nowIso()
  );
}

export async function notifyUsers(
  userIds: string[],
  input: { title: string; body?: string; type?: NotificationType; link?: string | null }
): Promise<void> {
  const unique = [...new Set(userIds.filter(Boolean))];
  await Promise.all(unique.map((userId) => notifyUser({ ...input, userId })));
}
