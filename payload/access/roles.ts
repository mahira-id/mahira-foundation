import type { Access, FieldAccess, PayloadRequest } from "payload";

/**
 * Staff roles (DEC-009, DEC-016): one role per staff user, Admin or Editor.
 * "Staff" means Admin + Editor. Anything else (no user, unknown role) gets
 * nothing: deny by default.
 */
export type StaffRole = "admin" | "editor";

export function staffRoleOf(req: PayloadRequest): StaffRole | null {
  return staffRoleOfUser(req.user);
}

/**
 * The same rule for a user without a request, e.g. the result of
 * `payload.auth({ headers })` (draft preview, lib/cms/staff-preview.ts).
 */
export function staffRoleOfUser(user: PayloadRequest["user"]): StaffRole | null {
  if (!user || user.collection !== "users") return null;
  return user.role === "admin" || user.role === "editor" ? user.role : null;
}

export const isAdmin: Access = ({ req }) => staffRoleOf(req) === "admin";

export const isStaff: Access = ({ req }) => staffRoleOf(req) !== null;

export const isAdminField: FieldAccess = ({ req }) => staffRoleOf(req) === "admin";

export const isStaffField: FieldAccess = ({ req }) => staffRoleOf(req) !== null;

/** Staff, or a public page reading through the server-side Local API. */
export const isStaffOrAnonymousLocalRead: Access = ({ req }) =>
  staffRoleOf(req) !== null || isAnonymousLocalRead(req);

/**
 * True for a server-side Local API call without a user (public pages).
 * REST requests carry `payloadAPI: "REST"` and never match, so anonymous REST
 * is denied (Owner 2026-11-10, P1 A). Public code must not pass
 * `overrideAccess: true`.
 */
export function isAnonymousLocalRead(req: PayloadRequest): boolean {
  return !req.user && req.payloadAPI === "local";
}

/**
 * Create access of the Join applications and their CVs (M8-03, DECISIONS
 * §2.27): only the server-side Local API without a user, i.e. the form
 * endpoint `POST /api/join/applications`. Anonymous REST and every staff
 * user (Editor and Admin) are denied, so `/api/applications` and
 * `/api/application-cvs` cannot be used to write records directly.
 */
export const isAnonymousLocalWrite: Access = ({ req }) => !req.user && req.payloadAPI === "local";

/**
 * `admin.hidden` of the Admin-only collections (M8-03, Owner answer 15):
 * the Join applications and CVs are not in the nav or routes of /admin for
 * an Editor. Display only; the access functions decide.
 */
export const hiddenUnlessAdmin = ({ user }: { user: unknown }): boolean =>
  staffRoleOfUser(user as PayloadRequest["user"]) !== "admin";

/** Admin: every staff user. Editor: only their own user. Others: nothing. */
export const isAdminOrSelf: Access = ({ req }) => {
  const role = staffRoleOf(req);
  if (role === "admin") return true;
  if (role === "editor" && req.user) return { id: { equals: req.user.id } };
  return false;
};
