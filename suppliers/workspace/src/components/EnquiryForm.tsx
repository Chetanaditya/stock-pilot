import { useState } from "react";
import { formatInr } from "../domain/pricing.js";
import type { EnquiryInput, OpResult, SavedEnquiry, WorkspaceState } from "../domain/types.js";

interface EnquiryFormProps {
  state: WorkspaceState;
  onSaveEnquiry: (input: EnquiryInput) => OpResult<SavedEnquiry>;
}

type FieldErrors = Partial<Record<keyof EnquiryInput | "lines", string>>;

const EMPTY_INPUT: EnquiryInput = {
  name: "",
  organisation: "",
  email: "",
  phone: "",
  city: "",
  notes: "",
};

export function EnquiryForm({ state, onSaveEnquiry }: EnquiryFormProps) {
  const [input, setInput] = useState<EnquiryInput>(EMPTY_INPUT);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState<SavedEnquiry | null>(null);
  const { totals } = state;
  const hasLines = totals.lines.length > 0;

  const setField = (field: keyof EnquiryInput, value: string) => {
    setInput((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setSaved(null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = onSaveEnquiry(input);
    if (!result.ok) {
      const field = (result.field ?? "lines") as keyof FieldErrors;
      setErrors({ [field]: result.reason });
      setSaved(null);
      return;
    }
    setErrors({});
    setSaved(result.data);
  };

  const fieldError = (field: keyof FieldErrors) =>
    errors[field] === undefined ? null : (
      <p className="ws-field-error" id={`err-${field}`} role="alert">
        {errors[field]}
      </p>
    );

  const describedBy = (field: keyof FieldErrors) =>
    errors[field] === undefined ? undefined : `err-${field}`;

  return (
    <section className="ws-panel ws-enquiry" aria-labelledby="ws-enquiry-title" id="enquiry">
      <h2 id="ws-enquiry-title">Enquiry draft</h2>
      <p className="ws-panel-note">
        Saving stores a draft <strong>on this device only, for this browser session</strong>. It
        is <strong>not sent to WorkSpace</strong> — no enquiry or order is placed, and your
        contact details are never stored in saved quotation data.
      </p>

      {saved !== null ? (
        <div className="ws-receipt" role="status">
          <h3>Local enquiry draft saved</h3>
          <p>
            Reference <strong>{saved.reference}</strong> · {saved.lineCount}{" "}
            {saved.lineCount === 1 ? "line" : "lines"} · {saved.totalQuantity} items · Total{" "}
            {formatInr(saved.totalExGstInr)} excl. GST · {saved.deliveryZoneLabel}
          </p>
          <p className="ws-note">
            This draft exists only in this browser tab session. Nothing has been sent to the
            supplier and no order has been placed.
          </p>
        </div>
      ) : (
        state.latestEnquiry !== null && (
          <p className="ws-note" role="status">
            Last saved this session: {state.latestEnquiry.reference} ·{" "}
            {formatInr(state.latestEnquiry.totalExGstInr)} excl. GST (local only, not sent).
            {state.enquiryCount > 1 && ` (${state.enquiryCount} drafts saved this session)`}
          </p>
        )
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="ws-form-grid">
          <div className="ws-field">
            <label htmlFor="enq-name">Contact person *</label>
            <input
              id="enq-name"
              type="text"
              autoComplete="name"
              value={input.name}
              onChange={(e) => setField("name", e.target.value)}
              aria-invalid={errors.name !== undefined}
              aria-describedby={describedBy("name")}
            />
            {fieldError("name")}
          </div>
          <div className="ws-field">
            <label htmlFor="enq-organisation">Organisation *</label>
            <input
              id="enq-organisation"
              type="text"
              autoComplete="organization"
              value={input.organisation}
              onChange={(e) => setField("organisation", e.target.value)}
              aria-invalid={errors.organisation !== undefined}
              aria-describedby={describedBy("organisation")}
            />
            {fieldError("organisation")}
          </div>
          <div className="ws-field">
            <label htmlFor="enq-email">Email *</label>
            <input
              id="enq-email"
              type="email"
              autoComplete="email"
              value={input.email}
              onChange={(e) => setField("email", e.target.value)}
              aria-invalid={errors.email !== undefined}
              aria-describedby={describedBy("email")}
            />
            {fieldError("email")}
          </div>
          <div className="ws-field">
            <label htmlFor="enq-phone">Mobile phone *</label>
            <input
              id="enq-phone"
              type="tel"
              autoComplete="tel"
              placeholder="10-digit Indian mobile, or +91…"
              value={input.phone}
              onChange={(e) => setField("phone", e.target.value)}
              aria-invalid={errors.phone !== undefined}
              aria-describedby={describedBy("phone")}
            />
            {fieldError("phone")}
          </div>
          <div className="ws-field ws-field-wide">
            <label htmlFor="enq-city">Delivery city *</label>
            <input
              id="enq-city"
              type="text"
              autoComplete="address-level2"
              value={input.city}
              onChange={(e) => setField("city", e.target.value)}
              aria-invalid={errors.city !== undefined}
              aria-describedby={describedBy("city")}
            />
            {fieldError("city")}
          </div>
          <div className="ws-field ws-field-wide">
            <label htmlFor="enq-notes">Notes (optional, max 500 characters)</label>
            <textarea
              id="enq-notes"
              rows={3}
              maxLength={500}
              value={input.notes}
              onChange={(e) => setField("notes", e.target.value)}
              aria-invalid={errors.notes !== undefined}
              aria-describedby={describedBy("notes")}
            />
            {fieldError("notes")}
          </div>
        </div>

        {errors.lines !== undefined && (
          <p className="ws-field-error" role="alert">
            {errors.lines}
          </p>
        )}
        <p className="ws-form-hint">
          {hasLines
            ? `${totals.totalQuantity} item(s) · ${formatInr(totals.totalExGstInr)} excl. GST (incl. delivery estimate)`
            : "Add at least one product to the quotation before saving."}
        </p>
        <button type="submit" className="ws-btn ws-btn-primary" disabled={!hasLines}>
          Save local enquiry draft
        </button>
      </form>
    </section>
  );
}
