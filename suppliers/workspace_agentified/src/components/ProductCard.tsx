import { useState } from "react";
import { availabilityFor } from "../domain/availability.js";
import { formatInr, parseQuantityInput } from "../domain/pricing.js";
import type { Product } from "../domain/types.js";
import { categoryLabel } from "../domain/search.js";

interface ProductCardProps {
  product: Product;
  onViewDetails: (productId: string) => void;
  onAddToQuote: (productId: string, quantity: number) => void;
}

export function ProductCard({ product, onViewDetails, onAddToQuote }: ProductCardProps) {
  const [quantityText, setQuantityText] = useState("1");
  const availability = availabilityFor(product);
  const monogram = product.name
    .split(" ")
    .filter((word) => /^[A-Z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join("");

  const handleAdd = () => {
    // Invalid formats become NaN so the service refuses them with feedback,
    // instead of truncating (e.g. 2.5) or falling back to 0.
    const quantity = parseQuantityInput(quantityText);
    onAddToQuote(product.id, quantity ?? Number.NaN);
  };

  return (
    <article className="ws-card">
      <div className="ws-card-visual" aria-hidden="true">
        <span className="ws-card-monogram">{monogram}</span>
        <span className="ws-card-sku">{product.id}</span>
      </div>
      <div className="ws-card-body">
        <p className="ws-card-category">{categoryLabel(product.categoryId)}</p>
        <h3 className="ws-card-title">{product.name}</h3>
        <p className="ws-card-blurb">{product.blurb}</p>
        <p className="ws-card-price">
          {formatInr(product.priceInr)}{" "}
          <span className="ws-card-price-note">excl. GST</span>
        </p>
        <p className="ws-card-bulk">Bulk discounts from 10 units — see details</p>
        <p
          className={`ws-stock ws-stock-${availability.status}`}
          aria-label={`Availability: ${availability.label}`}
        >
          <span aria-hidden="true">●</span> {availability.label}
          {availability.status !== "backorder" && (
            <span className="ws-stock-qty"> ({availability.availableQuantity} at {product.warehouse})</span>
          )}
          {availability.status === "backorder" && (
            <span className="ws-stock-qty"> · lead time ~{product.leadTimeDays} days</span>
          )}
        </p>
        <div className="ws-card-actions">
          <label className="ws-qty-label" htmlFor={`qty-${product.id}`}>
            Qty
          </label>
          <input
            id={`qty-${product.id}`}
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
          <button
            type="button"
            className="ws-btn ws-btn-ghost"
            onClick={() => onViewDetails(product.id)}
          >
            View details
          </button>
        </div>
      </div>
    </article>
  );
}
