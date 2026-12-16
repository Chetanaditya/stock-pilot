import { useState } from "react";
import { DELIVERY_ZONES, GST_NOTICE } from "../data/company.js";
import { formatInr, parseQuantityInput } from "../domain/pricing.js";
import type { DeliveryZoneId, WorkspaceState } from "../domain/types.js";

interface QuotePanelProps {
  state: WorkspaceState;
  onSetQuantity: (productId: string, quantity: number) => void;
  onRemoveLine: (productId: string) => void;
  onZoneChange: (zoneId: DeliveryZoneId) => void;
  onClearDraft: () => void;
}

function QuantityEditor({
  productId,
  name,
  quantity,
  onSetQuantity,
}: {
  productId: string;
  name: string;
  quantity: number;
  onSetQuantity: (productId: string, quantity: number) => void;
}) {
  // Transient edit text only; null means "not editing", so the input displays
  // the quantity prop (quotation state) directly and stays in sync with
  // stepper, manual and agent-driven updates.
  const [text, setText] = useState<string | null>(null);

  const commit = () => {
    if (text === null) return;
    const parsed = parseQuantityInput(text);
    setText(null);
    if (parsed === null) {
      // Invalid format: surface the service refusal (existing banner). NaN
      // can never reach the explicit-zero removal branch or a valid quantity.
      onSetQuantity(productId, Number.NaN);
      return;
    }
    if (parsed !== quantity) {
      onSetQuantity(productId, parsed);
    }
  };

  return (
    <div className="ws-line-qty">
      <button
        type="button"
        className="ws-stepper"
        aria-label={`Decrease quantity of ${name}`}
        onClick={() => {
          setText(null);
          onSetQuantity(productId, quantity - 1);
        }}
      >
        −
      </button>
      <label className="ws-visually-hidden" htmlFor={`line-qty-${productId}`}>
        Quantity for {name} (0 removes the line)
      </label>
      <input
        id={`line-qty-${productId}`}
        className="ws-qty-input"
        type="number"
        min={0}
        max={500}
        step={1}
        value={text ?? String(quantity)}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        inputMode="numeric"
      />
      <button
        type="button"
        className="ws-stepper"
        aria-label={`Increase quantity of ${name}`}
        onClick={() => {
          setText(null);
          onSetQuantity(productId, quantity + 1);
        }}
      >
        +
      </button>
    </div>
  );
}

/** Explicit availability wording for a quotation line: what is available now,
 * what remains, and the estimated replenishment time (never invented). */
function availabilityText(
  quantity: number,
  availability: WorkspaceState["lines"][number]["availability"],
): string {
  const { label, availableQuantity, fulfilment, leadTimeDays } = availability;
  if (fulfilment === "full") return label.toLowerCase();
  const immediate = Math.min(quantity, availableQuantity);
  const remaining = quantity - immediate;
  const estimate =
    leadTimeDays > 0
      ? ` in ~${leadTimeDays} ${leadTimeDays === 1 ? "day" : "days"} (estimate)`
      : " · replenishment estimate unavailable";
  if (fulfilment === "partial") {
    return `partially in stock · ${immediate} available now · remaining ${remaining}${estimate}`;
  }
  return availableQuantity > 0
    ? `on backorder · ${immediate} in stock now · remaining ${remaining}${estimate}`
    : `on backorder · none in stock now · ${quantity}${estimate}`;
}

export function QuotePanel({
  state,
  onSetQuantity,
  onRemoveLine,
  onZoneChange,
  onClearDraft,
}: QuotePanelProps) {
  const { totals, lines, zoneId } = state;

  return (
    <section className="ws-panel ws-quote" aria-labelledby="ws-quote-title">
      <div className="ws-panel-head">
        <h2 id="ws-quote-title">Quotation draft</h2>
        <span className="ws-version" title="Draft version, incremented on every change">
          v{state.version}
        </span>
      </div>
      <p className="ws-panel-note">
        Saved on this device as you work. Prices are illustrative demo figures, excl. GST.
      </p>

      {lines.length === 0 ? (
        <p className="ws-empty">
          Your quotation is empty. Add products from the catalog — bulk discounts apply
          automatically from 10 units per line.
        </p>
      ) : (
        <>
          <ul className="ws-quote-lines">
            {lines.map((line) => (
              <li key={line.productId} className="ws-quote-line">
                <div className="ws-line-main">
                  <p className="ws-line-name">
                    {line.name}{" "}
                    <span className="ws-line-sku">({line.productId})</span>
                  </p>
                  <p className="ws-line-meta">
                    {formatInr(line.listUnitPriceInr)} list
                    {line.appliedTier !== null && line.appliedTier.discountPercent > 0 && (
                      <>
                        {" "}· bulk −{line.appliedTier.discountPercent}% →{" "}
                        {formatInr(line.unitPriceInr)} each
                      </>
                    )}
                    {" · "}
                    {availabilityText(line.quantity, line.availability)}
                  </p>
                </div>
                <QuantityEditor
                  productId={line.productId}
                  name={line.name}
                  quantity={line.quantity}
                  onSetQuantity={onSetQuantity}
                />
                <p className="ws-line-total">{formatInr(line.netInr)}</p>
                <button
                  type="button"
                  className="ws-btn ws-btn-ghost ws-btn-small"
                  onClick={() => onRemoveLine(line.productId)}
                  aria-label={`Remove ${line.name} from quotation`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <div className="ws-field">
            <label htmlFor="ws-zone">Delivery region (from Hyderabad)</label>
            <select
              id="ws-zone"
              value={zoneId}
              onChange={(event) => onZoneChange(event.target.value as DeliveryZoneId)}
            >
              {DELIVERY_ZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.label} — {zone.detail}
                </option>
              ))}
            </select>
          </div>

          <dl className="ws-totals" aria-label="Quotation totals (excl. GST)">
            <div>
              <dt>List subtotal ({totals.totalQuantity} items)</dt>
              <dd>{formatInr(totals.grossInr)}</dd>
            </div>
            {totals.bulkDiscountInr > 0 && (
              <div>
                <dt>Bulk discount</dt>
                <dd>−{formatInr(totals.bulkDiscountInr)}</dd>
              </div>
            )}
            <div>
              <dt>Subtotal excl. GST</dt>
              <dd>{formatInr(totals.subtotalInr)}</dd>
            </div>
            <div>
              <dt>
                Delivery ({totals.deliveryMinDays}–{totals.deliveryMaxDays} days est.)
              </dt>
              <dd>{totals.deliveryFree ? "Free for this order value" : formatInr(totals.deliveryFeeInr)}</dd>
            </div>
            <div className="ws-totals-grand">
              <dt>Total excl. GST</dt>
              <dd>{formatInr(totals.totalExGstInr)}</dd>
            </div>
          </dl>
          <p className="ws-note">{GST_NOTICE}</p>

          <div className="ws-quote-actions">
            <a className="ws-btn ws-btn-primary" href="#enquiry">
              Continue to enquiry draft
            </a>
            <button type="button" className="ws-btn ws-btn-ghost" onClick={onClearDraft}>
              Clear draft
            </button>
          </div>
        </>
      )}
    </section>
  );
}
