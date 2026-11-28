import type { Role } from "./types";

export type Permission =
  | "manage_tournaments"
  | "manage_results"
  | "manage_payments"
  | "manage_players"
  | "manage_content"
  | "manage_settings"
  | "manage_roles"
  | "view_audit";

const MATRIX: Record<Role, Permission[]> = {
  super_admin: [
    "manage_tournaments",
    "manage_results",
    "manage_payments",
    "manage_players",
    "manage_content",
    "manage_settings",
    "manage_roles",
    "view_audit",
  ],
  admin: [
    "manage_tournaments",
    "manage_results",
    "manage_payments",
    "manage_players",
    "manage_content",
    "manage_settings",
    "view_audit",
  ],
  tournament_manager: ["manage_tournaments", "manage_results"],
  payment_manager: ["manage_payments"],
  player: [],
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return MATRIX[role]?.includes(permission) ?? false;
}

export function isStaff(role: Role | undefined | null): boolean {
  return role === "admin" || role === "super_admin" || role === "tournament_manager" || role === "payment_manager";
}

export function canAccessAdmin(role: Role | undefined | null): boolean {
  return isStaff(role);
}

const STAFF_ROLES: Role[] = ["super_admin", "admin", "tournament_manager", "payment_manager"];

export function rolesWith(permission: Permission): Role[] {
  return STAFF_ROLES.filter((role) => can(role, permission));
}

export function roleLabel(role: Role): string {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "admin":
      return "Admin";
    case "tournament_manager":
      return "Tournament Manager";
    case "payment_manager":
      return "Payment Manager";
    default:
      return "Player";
  }
}
