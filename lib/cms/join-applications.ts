import type { Payload, RequiredDataFromCollectionSlug } from "payload";

import { readErrorLabel } from "@/lib/home/homepage-view";
import type { ApplicationValue } from "@/lib/join/application-input";
import type { Application } from "@/payload/payload-types";

/**
 * Server-only. The write path of the Join form (M8-03, DECISIONS §2.27;
 * Owner answers 13–17): the endpoint `POST /api/join/applications` calls
 * submitApplication after every check passed (lib/join/application-input.ts).
 *
 * 1. The CV goes to `application-cvs` (private bucket `applications`)
 *    through the Local API without a user and with `overrideAccess: false`,
 *    so Payload's create access (isAnonymousLocalWrite), the PDF content
 *    check and the 2 MB hook all apply.
 * 2. The application goes to `applications` the same way, pointing to the
 *    CV; `status` (`baru`) and `consentAt` are set by the collection hook.
 * 3. When step 2 fails, the CV just stored is deleted again, so no CV is
 *    left without its application. This delete is the one documented
 *    `overrideAccess: true` of the feature: anonymous code has no delete
 *    access to CVs (Admin only), and it deletes only the id step 1 returned.
 *
 * Any failure throws ApplicationSaveError (fixed message, no cause). The
 * log carries the operation and the error name only: no name, email,
 * file name, object key or id.
 */
export type ApplicationWritePort = Pick<Payload, "create" | "delete">;

/** The checked CV: its bytes and the object key (cvObjectName). */
export type ApplicationCvInput = { data: Uint8Array; name: string };

export class ApplicationSaveError extends Error {
  constructor() {
    super("Application could not be saved");
    this.name = "ApplicationSaveError";
  }
}

/** The stored fields of an application; `status` and `consentAt` are left out because the collection hook sets them. */
type ApplicationData = Omit<Application, "id" | "status" | "consentAt" | "createdAt" | "updatedAt">;

function applicationData(value: ApplicationValue, cvId: number): ApplicationData {
  return {
    opportunity: value.opportunity,
    submittedLocale: value.submittedLocale,
    fullName: value.fullName,
    email: value.email,
    phone: value.phone,
    city: value.city,
    currentStatus: value.currentStatus,
    institution: value.institution,
    fieldOfStudy: value.fieldOfStudy,
    motivation: value.motivation,
    cv: cvId,
    availableFrom: `${value.availableFrom}T00:00:00.000Z`,
    availabilityDuration: value.availabilityDuration,
    portfolioUrl: value.portfolioUrl,
    experience: value.experience,
    referralSource: value.referralSource,
  };
}

export async function submitApplication(payload: ApplicationWritePort, value: ApplicationValue, cv: ApplicationCvInput): Promise<void> {
  const data = Buffer.from(cv.data.buffer, cv.data.byteOffset, cv.data.byteLength);
  let cvId: number;
  try {
    const stored = await payload.create({
      collection: "application-cvs",
      // `status` is system-set (setFileStatus); the file fields come from the upload.
      data: {} as RequiredDataFromCollectionSlug<"application-cvs">,
      file: { data, mimetype: "application/pdf", name: cv.name, size: data.length },
      depth: 0,
      overrideAccess: false,
    });
    cvId = stored.id;
  } catch (error) {
    console.error("[join-application] CV save failed:", readErrorLabel(error));
    throw new ApplicationSaveError();
  }
  try {
    await payload.create({
      collection: "applications",
      data: applicationData(value, cvId) as RequiredDataFromCollectionSlug<"applications">,
      depth: 0,
      overrideAccess: false,
    });
  } catch (error) {
    console.error("[join-application] application save failed:", readErrorLabel(error));
    try {
      // The one documented exception (module comment, step 3): remove the orphan CV.
      await payload.delete({ collection: "application-cvs", id: cvId, overrideAccess: true });
    } catch (cleanupError) {
      console.error("[join-application] CV cleanup failed:", readErrorLabel(cleanupError));
    }
    throw new ApplicationSaveError();
  }
}
