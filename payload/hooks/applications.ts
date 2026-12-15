import type { CollectionBeforeChangeHook } from "payload";

/**
 * System fields of a new Join application (M8-03, DECISIONS §2.27; Owner
 * answer 17): `status` starts as `baru` and `consentAt` is the time the
 * server stores the application. Client values never count: the fields'
 * create access is false (field access runs in beforeValidate, before this
 * hook), and this hook overwrites them anyway. Updates keep the stored
 * values; only Admin may change `status` afterwards.
 */
export const setApplicationSystemFields: CollectionBeforeChangeHook = ({ data, operation }) =>
  operation === "create" ? { ...data, status: "baru", consentAt: new Date().toISOString() } : data;
