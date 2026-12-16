import { getDictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/locales";
import { FIELD_KEYS, type FieldKey } from "@/lib/join/application-input";
/**
 * Status blocks of an apply page (M8-03, DECISIONS §2.27 answers 13, 16): the
 * on-screen confirmation (no email is sent), the "not open yet" notice, the
 * save-failed alert and the error summary of an invalid answer. Server
 * components; the text always carries the meaning, the bar colour only
 * supports it. Request input is never echoed: the summary lists the labels of
 * known field keys only (`fields=` is cut to FIELD_KEYS by readInvalidFields).
 */
const BOX = "max-w-2xl border-l-4 bg-silver px-4 py-3 text-base leading-relaxed text-ink";
export function ApplicationSent({ locale }: { locale: Locale }) {
  const text = getDictionary(locale).join.form;
  return (
    <div className={`${BOX} border-green`} data-join-confirmation role="status">
      <p className="font-bold">{text.sentTitle}</p>
      <p className="mt-1">{text.sentBody}</p>
    </div>
  );
}
export function ApplicationClosed({ locale }: { locale: Locale }) {
  return (
    <p className={`${BOX} border-orange`} data-join-closed role="status">
      {getDictionary(locale).join.form.closedBody}
    </p>
  );
}
export function ApplicationSaveError({ locale }: { locale: Locale }) {
  return (
    <p className={`${BOX} border-orange mb-8`} data-join-error role="alert">
      {getDictionary(locale).join.form.errorBody}
    </p>
  );
}
export function ApplicationInvalid({ locale, fields }: { locale: Locale; fields: readonly FieldKey[] }) {
  const text = getDictionary(locale).join.form;
  const known = FIELD_KEYS.filter((key) => fields.includes(key));
  return (
    <div className={`${BOX} mb-8 border-orange`} data-join-invalid role="alert">
      <p className="font-bold">{text.invalidHeading}</p>
      {known.length > 0 ? (
        <ul className="mt-2 list-disc pl-5">
          {known.map((key) => (
            <li key={key}>
              <a className="font-semibold text-brand-700 underline underline-offset-4 hover:text-brand-900" href={`#field-${key}`}>
                {key === "consent" ? text.consentShort : text.fields[key]}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-2 text-sm text-ink-soft">{text.invalidNote}</p>
    </div>
  );
}
