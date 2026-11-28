export type ActionState = {
  ok: boolean;
  message?: string;
  errors?: Record<string, string>;
  fieldValues?: Record<string, string>;
};

export const initialActionState: ActionState = { ok: false };

export function fail(message: string, errors?: Record<string, string>): ActionState {
  return { ok: false, message, errors };
}

export function succeed(message?: string): ActionState {
  return { ok: true, message };
}

export function isUniqueViolation(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return text.includes("UNIQUE constraint failed");
}
