import type { CollectionConfig } from "payload";
import { isAdmin, isAdminField, isAdminOrSelf } from "../access/roles";
import { firstUserIsAdmin } from "../hooks/first-user-is-admin";
import { keepOneAdminOnDelete, keepOneAdminOnRoleChange } from "../hooks/keep-one-admin";

/**
 * Staff identity (Admin/Editor) for the Payload admin. Separate from public
 * users (DEC-009). There is no public self-registration.
 *
 * Staff user management is Admin only (ACCESS-POLICY §6, DEC-016): only Admin
 * creates, deletes or unlocks users and changes roles. An Editor reads and
 * updates only their own user (e.g. password) and cannot change `role`.
 * The last Admin can be neither demoted nor deleted.
 *
 * Login lockout (M4-02, DECISIONS §2.22 decision 12; Owner answer 4 to the
 * M4 PR-1 plan): 5 failed logins lock the account for 10 minutes. These are
 * Payload 3.93.0's defaults, written out so an upgrade cannot change them
 * silently; the `login_attempts` and `lock_until` columns exist since the
 * initial migration, so no schema change. An Admin can unlock early.
 *
 * Auth cookie (M4-02 security review): `Secure` on Vercel (Production and
 * Preview, both https), so the browser never sends the staff session over
 * plain http; local `next start` on http://localhost keeps it off.
 * `SameSite=Lax` stays Payload's default.
 */
export const STAFF_MAX_LOGIN_ATTEMPTS = 5;
export const STAFF_LOCK_TIME_MS = 600_000;

/** Whether Payload's auth cookie gets `Secure`: only on a Vercel deployment (https). */
export function staffCookieSecure(vercelEnv: string | undefined = process.env.VERCEL_ENV): boolean {
  return vercelEnv === "production" || vercelEnv === "preview";
}

export const Users: CollectionConfig = {
  slug: "users",
  auth: {
    maxLoginAttempts: STAFF_MAX_LOGIN_ATTEMPTS,
    lockTime: STAFF_LOCK_TIME_MS,
    cookies: { secure: staffCookieSecure() },
  },
  admin: {
    useAsTitle: "email",
  },
  access: {
    create: isAdmin,
    read: isAdminOrSelf,
    update: isAdminOrSelf,
    delete: isAdmin,
    unlock: isAdmin,
  },
  hooks: {
    // Owner 2026-11-10, P5 A: the first user of an empty database is Admin.
    beforeChange: [firstUserIsAdmin, keepOneAdminOnRoleChange],
    beforeDelete: [keepOneAdminOnDelete],
  },
  fields: [
    {
      // DEC-016: one role per staff user. Only Admin may set or change it.
      name: "role",
      type: "select",
      required: true,
      defaultValue: "editor",
      options: [
        { label: "Admin", value: "admin" },
        { label: "Editor", value: "editor" },
      ],
      access: {
        create: isAdminField,
        update: isAdminField,
      },
      admin: {
        position: "sidebar",
      },
    },
  ],
};
