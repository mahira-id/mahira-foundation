import type { ReactNode } from "react";
import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import {
  APPLICATION_LIMITS,
  CURRENT_STATUSES,
  HONEYPOT_FIELD,
  LOCALE_FIELD,
  OPPORTUNITY_FIELD,
  type FieldKey,
} from "@/lib/join/application-input";
import { privacyPath } from "@/lib/privacy/privacy-content";
/**
 * The application form of an apply page (M8-03, DECISIONS §2.27 answers 13,
 * 16, 18; approved form fields). Server component, plain HTML: a
 * full-document multipart POST to `/api/join/applications`, answered with
 * 303 back to the apply page (no client JavaScript, no account). The
 * browser's own checks (`required`, `type`, `maxLength`, `accept`) only
 * help; the endpoint checks everything again. Structure kept by any
 * restyling (asserted by tests/integration/join.test.ts): `form[data-join-form]`
 * with `enctype="multipart/form-data"`, hidden `locale` and `opportunity`,
 * one labelled control per field with `id="field-<key>"`, the honeypot
 * wrapper `[data-join-honeypot][aria-hidden="true"]`, the error summary
 * `[data-join-invalid]` that lists the known failing fields, and
 * `aria-invalid` on those fields. Plain text only. Tokens only (DEC-024).
 */
const INPUT_CLASS = "mt-2 block min-h-11 w-full rounded-sm border border-dark-silver bg-white px-3 py-2 text-base text-ink";
const LABEL_CLASS = "block text-sm font-semibold text-ink";
const HINT_CLASS = "mt-1.5 text-sm text-muted";
const ERROR_CLASS = "mt-1.5 text-sm font-semibold text-ink";
type Common = { name: FieldKey; label: string; invalid: boolean; invalidText: string; optionalText?: string; hint?: string };
function describedBy(name: FieldKey, hint: string | undefined, invalid: boolean): string | undefined {
  const ids = [hint ? `hint-${name}` : null, invalid ? `error-${name}` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}
function Wrapper({ name, label, optionalText, hint, invalid, invalidText, children }: Common & { children: ReactNode }) {
  return (
    <div className="mt-6" data-join-field={name}>
      <label className={LABEL_CLASS} htmlFor={`field-${name}`}>
        {label}
        {optionalText ? <span className="font-normal text-muted"> {optionalText}</span> : null}
      </label>
      {children}
      {hint ? (
        <p className={HINT_CLASS} id={`hint-${name}`}>
          {hint}
        </p>
      ) : null}
      {invalid ? (
        <p className={ERROR_CLASS} data-join-field-error id={`error-${name}`}>
          {invalidText}
        </p>
      ) : null}
    </div>
  );
}
type InputProps = Common & {
  type?: "text" | "email" | "tel" | "url" | "date";
  required?: boolean;
  maxLength?: number;
  autoComplete?: string;
  pattern?: string;
  min?: string;
};
function TextInput({ type = "text", required = true, maxLength, autoComplete, pattern, min, ...common }: InputProps) {
  const { name, invalid, hint } = common;
  return (
    <Wrapper {...common}>
      <input
        aria-describedby={describedBy(name, hint, invalid)}
        aria-invalid={invalid ? true : undefined}
        autoCapitalize={type === "email" || type === "url" ? "none" : undefined}
        autoComplete={autoComplete}
        className={INPUT_CLASS}
        id={`field-${name}`}
        maxLength={maxLength}
        min={min}
        name={name}
        pattern={pattern}
        required={required}
        spellCheck={type === "email" || type === "url" ? false : undefined}
        type={type}
      />
    </Wrapper>
  );
}
function TextArea({ required = true, maxLength, ...common }: Common & { required?: boolean; maxLength: number }) {
  const { name, invalid, hint } = common;
  return (
    <Wrapper {...common}>
      <textarea
        aria-describedby={describedBy(name, hint, invalid)}
        aria-invalid={invalid ? true : undefined}
        className={`${INPUT_CLASS} min-h-40`}
        id={`field-${name}`}
        maxLength={maxLength}
        name={name}
        required={required}
        rows={6}
      />
    </Wrapper>
  );
}
export function ApplicationForm({
  locale,
  opportunityId,
  invalidFields,
  minDate,
}: {
  locale: Locale;
  opportunityId: number;
  /** Known keys of `?fields=` (an invalid answer of the endpoint); empty otherwise. */
  invalidFields: readonly FieldKey[];
  /** Earliest `availableFrom` the browser offers (`YYYY-MM-DD`). */
  minDate: string;
}) {
  const { form: text } = getDictionary(locale).join;
  const bad = new Set<FieldKey>(invalidFields);
  const common = (name: Exclude<FieldKey, "consent">, hint?: string, optional = false): Common => ({
    name,
    label: text.fields[name],
    invalid: bad.has(name),
    invalidText: text.invalidField,
    hint,
    optionalText: optional ? text.optional : undefined,
  });
  const statusBad = bad.has("currentStatus");
  const consentBad = bad.has("consent");
  return (
    <form action="/api/join/applications" className="max-w-2xl" data-join-form encType="multipart/form-data" method="post">
      <input name={LOCALE_FIELD} type="hidden" value={locale} />
      <input name={OPPORTUNITY_FIELD} type="hidden" value={opportunityId} />
      <TextInput {...common("fullName")} autoComplete="name" maxLength={APPLICATION_LIMITS.fullName} />
      <TextInput {...common("email")} autoComplete="email" maxLength={APPLICATION_LIMITS.email} type="email" />
      <TextInput {...common("phone")} autoComplete="tel" maxLength={21} pattern="\+?[0-9 \(\)\-]{8,20}" type="tel" />
      <TextInput {...common("city")} autoComplete="address-level2" maxLength={APPLICATION_LIMITS.city} />
      <fieldset
        aria-describedby={statusBad ? "error-currentStatus" : undefined}
        className="mt-6"
        data-join-field="currentStatus"
        id="field-currentStatus"
      >
        <legend className={LABEL_CLASS}>{text.fields.currentStatus}</legend>
        <div className="mt-2 space-y-2">
          {CURRENT_STATUSES.map((status) => (
            <div className="flex min-h-11 items-center gap-3" key={status.value}>
              <input
                className="h-5 w-5 accent-brand-500"
                id={`field-currentStatus-${status.value}`}
                name="currentStatus"
                required
                type="radio"
                value={status.value}
              />
              <label className="text-base text-ink" htmlFor={`field-currentStatus-${status.value}`}>
                {text.currentStatuses[status.value]}
              </label>
            </div>
          ))}
        </div>
        {statusBad ? (
          <p className={ERROR_CLASS} data-join-field-error id="error-currentStatus">
            {text.invalidField}
          </p>
        ) : null}
      </fieldset>
      <TextInput {...common("institution")} autoComplete="organization" maxLength={APPLICATION_LIMITS.institution} />
      <TextInput {...common("fieldOfStudy")} maxLength={APPLICATION_LIMITS.fieldOfStudy} />
      <TextArea {...common("motivation", text.motivationHint)} maxLength={APPLICATION_LIMITS.motivation} />
      <Wrapper {...common("cv", text.cvHint)}>
        <input
          accept="application/pdf,.pdf"
          aria-describedby={describedBy("cv", text.cvHint, bad.has("cv"))}
          aria-invalid={bad.has("cv") ? true : undefined}
          className={`${INPUT_CLASS} py-2`}
          id="field-cv"
          name="cv"
          required
          type="file"
        />
      </Wrapper>
      <TextInput {...common("availableFrom", text.availableFromHint)} min={minDate} type="date" />
      <TextInput {...common("availabilityDuration", text.availabilityDurationHint)} maxLength={APPLICATION_LIMITS.availabilityDuration} />
      <TextInput {...common("portfolioUrl", undefined, true)} maxLength={APPLICATION_LIMITS.portfolioUrl} required={false} type="url" />
      <TextArea {...common("experience", text.motivationHint, true)} maxLength={APPLICATION_LIMITS.experience} required={false} />
      <TextInput {...common("referralSource", undefined, true)} maxLength={APPLICATION_LIMITS.referralSource} required={false} />
      <div className="mt-8 border-t border-line pt-6" data-join-field="consent">
        <div className="flex items-start gap-3">
          <input
            aria-describedby={consentBad ? "error-consent" : "consent-privacy"}
            aria-invalid={consentBad ? true : undefined}
            className="mt-1 h-5 w-5 shrink-0 accent-brand-500"
            id="field-consent"
            name="consent"
            required
            type="checkbox"
          />
          <label className="text-base leading-relaxed text-ink" htmlFor="field-consent">
            {text.consent}
          </label>
        </div>
        <p className="mt-2 pl-8 text-sm" id="consent-privacy">
          <a
            className="font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-900"
            data-join-privacy
            href={privacyPath(locale)}
            rel="noopener noreferrer"
            target="_blank"
          >
            {text.privacyLink}
          </a>
        </p>
        {consentBad ? (
          <p className={`${ERROR_CLASS} pl-8`} data-join-field-error id="error-consent">
            {text.invalidField}
          </p>
        ) : null}
      </div>
      {/* Honeypot: people never see or reach it; a bot that fills every text field fills it (DECISIONS §2.22 decision 11). */}
      <div aria-hidden="true" className="sr-only" data-join-honeypot>
        <label htmlFor="field-website">{text.honeypot}</label>
        <input autoComplete="off" id="field-website" name={HONEYPOT_FIELD} tabIndex={-1} type="text" />
      </div>
      <button className="btn btn-primary mt-8" type="submit">
        {text.submit}
      </button>
    </form>
  );
}
