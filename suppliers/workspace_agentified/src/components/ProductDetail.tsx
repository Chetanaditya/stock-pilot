import { useEffect, useRef, useState } from "react";
import { GST_NOTICE } from "../data/company.js";
import { availabilityFor } from "../domain/availability.js";
import { formatInr, parseQuantityInput, unitPriceInr } from "../domain/pricing.js";
import { categoryLabel } from "../domain/search.js";
import type { Product } from "../domain/types.js";

interface ProductDetailProps {
  product: Product;
  onClose: () => void;
  onAddToQuote: (productId: string, quantity: number) => void;
}

export function ProductDetail({ product, onClose, onAddToQuote }: ProductDetailProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [quantityText, setQuantityText] = useState("1");
  const availability = availabilityFor(product);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  }, []);

  const handleAdd = () => {
    // Invalid formats become NaN so the service refuses them with feedback,
    // instead of truncating (e.g. 2.5) or falling back to 0.
    const quantity = parseQuantityInput(quantityText);
    onAddToQuote(product.id, quantity ?? Number.NaN);
  };

  return (
    <dialog
      ref={dialogRef}
      className="ws-dialog"
      aria-labelledby="ws-detail-title"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="ws-dialog-head">
        <div>
          <p className="ws-card-category">
            {categoryLabel(product.categoryId)} · {product.id}
          </p>
          <h2 id="ws-detail-title">{product.name}</h2>
        </div>
        <button
          type="button"
          className="ws-btn ws-btn-ghost"
          onClick={onClose}
          data-autofocus
          aria-label={`Close details for ${product.name}`}
        >
          Close ✕
        </button>
      </div>

      <p>{product.description}</p>

      <dl className="ws-detail-facts">
        <div>
          <dt>List price</dt>
          <dd>
            {formatInr(product.priceInr)} <span className="ws-card-price-note">excl. GST</span>
          </dd>
        </div>
        <div>
          <dt>Availability</dt>
          <dd>
            {availability.label}
            {availability.status !== "backorder"
              ? ` — ${availability.availableQuantity} available at ${product.warehouse}`
              : ` — lead time ~${product.leadTimeDays} days`}
          </dd>
        </div>
        <div>
          <dt>Warranty (demo terms)</dt>
          <dd>
            {product.warrantyYears} {product.warrantyYears === 1 ? "year" : "years"} —{" "}
            {product.warrantyNote}
          </dd>
        </div>
        <div>
          <dt>Finishes</dt>
          <dd>{product.finishes.join(", ")}</dd>
        </div>
      </dl>

      <h3>Bulk pricing tiers (excl. GST)</h3>
      <table className="ws-table">
        <thead>
          <tr>
            <th scope="col">Quantity</th>
            <th scope="col">Discount</th>
            <th scope="col">Unit price at this quantity</th>
          </tr>
        </thead>
        <tbody>
          {product.tiers.map((tier) => (
            <tr key={tier.minQuantity}>
              <td>{tier.minQuantity}+</td>
              <td>{tier.discountPercent === 0 ? "—" : `${tier.discountPercent}%`}</td>
              <td>{formatInr(unitPriceInr(product, tier.minQuantity))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="ws-note">{GST_NOTICE}</p>

      <h3>Specifications</h3>
      <table className="ws-table">
        <tbody>
          {product.specifications.map((spec) => (
            <tr key={spec.label}>
              <th scope="row">{spec.label}</th>
              <td>{spec.value}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">Packed weight</th>
            <td>{product.weightKg} kg (demo figure)</td>
          </tr>
        </tbody>
      </table>

      <div className="ws-dialog-actions">
        <label className="ws-qty-label" htmlFor="ws-detail-qty">
          Quantity
        </label>
        <input
          id="ws-detail-qty"
          className="ws-qty-input"
          type="number"
          min={1}
          max={500}
          step={1}
          value={quantityText}
          onChange={(event) => setQuantityText(event.target.value)}
          inputMode="numeric"
        />
        <button type="button" className="ws-btn ws-btn-primary" onClick={handleAdd}>
          Add to quotation
        </button>
      </div>
    </dialog>
  );
}
