import { useMemo, useState, useSyncExternalStore } from "react";
import { EnquiryForm } from "./components/EnquiryForm.js";
import { Filters } from "./components/Filters.js";
import { ProductCard } from "./components/ProductCard.js";
import { ProductDetail } from "./components/ProductDetail.js";
import { QuotePanel } from "./components/QuotePanel.js";
import { CATEGORIES } from "./data/catalog.js";
import { COMPANY, DELIVERY_ZONES, DEMO_NOTICE, GST_NOTICE } from "./data/company.js";
import { workspaceService } from "./domain/service.js";
import { catalogFinishes, searchProducts } from "./domain/search.js";
import type { DeliveryZoneId, EnquiryInput, OpResult, QuoteTotals, SearchCriteria } from "./domain/types.js";
import "./App.css";

const DEFAULT_CRITERIA: SearchCriteria = {
  query: "",
  categoryId: "all",
  minPriceInr: null,
  maxPriceInr: null,
  finish: null,
  inStockOnly: false,
  sort: "featured",
};

export default function App() {
  // One shared service instance (src/domain/service.ts) drives the whole UI.
  const state = useSyncExternalStore(
    workspaceService.subscribe,
    workspaceService.getState,
    workspaceService.getState,
  );
  const [criteria, setCriteria] = useState<SearchCriteria>(DEFAULT_CRITERIA);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const results = useMemo(
    () => searchProducts(state.products, criteria),
    [state.products, criteria],
  );
  const finishes = useMemo(() => catalogFinishes(state.products), [state.products]);
  const selectedProduct =
    selectedProductId === null
      ? null
      : (state.products.find((p) => p.id === selectedProductId) ?? null);

  const patchCriteria = (patch: Partial<SearchCriteria>) =>
    setCriteria((prev) => ({ ...prev, ...patch }));

  const productName = (productId: string) =>
    state.products.find((p) => p.id === productId)?.name ?? productId;

  const handleAddToQuote = (productId: string, quantity: number): OpResult<QuoteTotals> => {
    const result = workspaceService.addLine(productId, quantity);
    setStatusMessage(
      result.ok
        ? `Added ${quantity} × ${productName(productId)} to your quotation.`
        : result.reason,
    );
    return result;
  };

  const handleSetQuantity = (productId: string, quantity: number) => {
    const result = workspaceService.setLineQuantity(productId, quantity);
    setStatusMessage(result.ok ? "Quotation updated." : result.reason);
  };

  const handleRemoveLine = (productId: string) => {
    workspaceService.removeLine(productId);
    setStatusMessage(`Removed ${productName(productId)} from your quotation.`);
  };

  const handleZoneChange = (zoneId: DeliveryZoneId) => {
    const result = workspaceService.setDeliveryZone(zoneId);
    setStatusMessage(result.ok ? "Delivery region updated." : result.reason);
  };

  const handleClearDraft = () => {
    workspaceService.clearDraft();
    setStatusMessage("Quotation draft cleared from this device.");
  };

  const handleSaveEnquiry = (input: EnquiryInput) => {
    const result = workspaceService.saveEnquiry(input);
    setStatusMessage(
      result.ok
        ? `Local enquiry draft ${result.data.reference} saved on this device only — not sent to the supplier.`
        : result.reason,
    );
    return result;
  };

  return (
    <div className="ws-app">
      <a className="ws-skip-link" href="#catalog">
        Skip to catalog
      </a>

      <header className="ws-header">
        <div className="ws-container ws-header-inner">
          <p className="ws-brand">
            <span className="ws-brand-mark" aria-hidden="true">
              W
            </span>
            {COMPANY.name}
            <span className="ws-brand-sub">Office furniture · {COMPANY.baseCity}</span>
          </p>
          <nav className="ws-nav" aria-label="Primary">
            <a href="#catalog">Catalog</a>
            <a href="#quotation">Quotation ({state.totals.totalQuantity})</a>
            <a href="#enquiry">Enquiry draft</a>
            <a href="#delivery">Delivery</a>
            <a
              className="ws-nav-assistant"
              href="#assistant"
              onClick={() => {
                // Enhance the native anchor jump by focusing the assistant chat
                // input (the convention site.js uses), without re-booting it.
                window.setTimeout(() => {
                  const input = document.querySelector<HTMLInputElement>("#ns-input");
                  if (input === null) return;
                  const rect = input.getBoundingClientRect();
                  const alreadyVisible =
                    rect.top >= 0 && rect.bottom <= window.innerHeight;
                  input.focus({ preventScroll: alreadyVisible });
                }, 0);
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
              Ask WorkSpace
            </a>
          </nav>
        </div>
        <p className="ws-demo-banner" role="note">
          Demonstration website — {DEMO_NOTICE} All prices are in INR and exclude GST.
        </p>
      </header>

      <main>
        <section className="ws-hero">
          <div className="ws-container">
            <h1>Furnish the office, price it in bulk.</h1>
            <p className="ws-hero-text">
              Browse {state.products.length} demonstration products across {CATEGORIES.length}{" "}
              categories, check indicative stock and lead times, and build a bulk quotation
              with tier pricing and a delivery estimate from {COMPANY.baseCity}.
            </p>
            <p className="ws-hero-note">
              Catalogue date: {state.todayLabel} · {GST_NOTICE}
            </p>
            <div className="ws-hero-actions">
              <a className="ws-btn ws-btn-primary" href="#catalog">
                Browse catalog
              </a>
              <a className="ws-btn ws-btn-ghost-light" href="#quotation">
                View quotation draft ({state.totals.totalQuantity})
              </a>
            </div>
          </div>
        </section>

        <p className="ws-status ws-visually-hidden" role="status" aria-live="polite">
          {statusMessage}
        </p>
        {statusMessage !== "" && (
          <div className="ws-container">
            <p className="ws-status-banner" role="status">
              {statusMessage}
            </p>
          </div>
        )}

        <section id="catalog" className="ws-container ws-section" aria-labelledby="ws-catalog-title">
          <h2 id="ws-catalog-title">Product catalog</h2>
          <p className="ws-section-intro">
            List prices are illustrative demo figures in INR, excl. GST. Bulk tier discounts
            apply per line from 10 units. Stock and lead times are demo values.
          </p>
          <Filters
            criteria={criteria}
            finishes={finishes}
            resultCount={results.length}
            onChange={patchCriteria}
            onClear={() => setCriteria(DEFAULT_CRITERIA)}
          />
          {results.length === 0 ? (
            <div className="ws-empty ws-empty-large" role="status">
              <p>No products match those filters. Try widening the price range or clearing the search.</p>
              <button
                type="button"
                className="ws-btn ws-btn-ghost"
                onClick={() => setCriteria(DEFAULT_CRITERIA)}
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="ws-grid">
              {results.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onViewDetails={setSelectedProductId}
                  onAddToQuote={handleAddToQuote}
                />
              ))}
            </div>
          )}
        </section>

        <section id="quotation" className="ws-container ws-section" aria-labelledby="ws-quote-title">
          <h2 className="ws-visually-hidden">Quotation and enquiry</h2>
          <div className="ws-quote-layout">
            <QuotePanel
              state={state}
              onSetQuantity={handleSetQuantity}
              onRemoveLine={handleRemoveLine}
              onZoneChange={handleZoneChange}
              onClearDraft={handleClearDraft}
            />
            <EnquiryForm state={state} onSaveEnquiry={handleSaveEnquiry} />
          </div>
        </section>

        <section id="delivery" className="ws-container ws-section" aria-labelledby="ws-delivery-title">
          <h2 id="ws-delivery-title">Delivery from Hyderabad</h2>
          <p className="ws-section-intro">
            Indicative demonstration delivery zones, fees and timelines. Final delivery charges
            are confirmed on quotation, together with GST.
          </p>
          <div className="ws-zone-grid">
            {DELIVERY_ZONES.map((zone) => (
              <article key={zone.id} className="ws-zone-card">
                <h3>{zone.label}</h3>
                <p>{zone.detail}</p>
                <dl>
                  <div>
                    <dt>Indicative timeline</dt>
                    <dd>
                      {zone.minDays}–{zone.maxDays} days
                    </dd>
                  </div>
                  <div>
                    <dt>Delivery fee (demo)</dt>
                    <dd>
                      {zone.freeDeliveryAboveInr === null
                        ? `₹${zone.baseFeeInr.toLocaleString("en-IN")}`
                        : `₹${zone.baseFeeInr.toLocaleString("en-IN")}, free over ₹${zone.freeDeliveryAboveInr.toLocaleString("en-IN")} (excl. GST)`}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>

          <div className="ws-process">
            <h3>How a demonstration quotation works</h3>
            <ol>
              <li>Choose products and quantities — bulk tiers discount automatically.</li>
              <li>Pick a delivery region to see the estimated fee and timeline (excl. GST).</li>
              <li>Save a local enquiry draft — it stays on this device and is never sent.</li>
              <li>In a real deployment, the supplier would confirm price, GST, stock and delivery.</li>
            </ol>
          </div>
        </section>
      </main>

      <footer className="ws-footer">
        <div className="ws-container">
          <p>
            <strong>{COMPANY.name}</strong> · {COMPANY.baseCity} · {COMPANY.email} ·{" "}
            {COMPANY.phone} · {COMPANY.hours}
          </p>
          <p>{DEMO_NOTICE}</p>
          <p>{GST_NOTICE}</p>
          <p>
            Demonstration build: quotations and enquiry drafts are stored only in this browser.
            No enquiry or order is sent to any supplier from this page.
          </p>
        </div>
      </footer>

      {selectedProduct !== null && (
        <ProductDetail
          product={selectedProduct}
          onClose={() => setSelectedProductId(null)}
          onAddToQuote={handleAddToQuote}
        />
      )}
    </div>
  );
}
