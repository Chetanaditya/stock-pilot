import { CATEGORIES } from "../data/catalog.js";
import { formatInr } from "../domain/pricing.js";
import type { CategoryId, SearchCriteria, SortId } from "../domain/types.js";

interface FiltersProps {
  criteria: SearchCriteria;
  finishes: string[];
  resultCount: number;
  onChange: (patch: Partial<SearchCriteria>) => void;
  onClear: () => void;
}

const SORT_OPTIONS: { value: SortId; label: string }[] = [
  { value: "featured", label: "Featured" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name A–Z" },
  { value: "lead-time", label: "Shortest lead time" },
];

function parsePrice(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

export function Filters({ criteria, finishes, resultCount, onChange, onClear }: FiltersProps) {
  return (
    <section className="ws-filters" aria-label="Catalog filters">
      <div className="ws-filters-row">
        <div className="ws-field ws-field-search">
          <label htmlFor="ws-search">Search products</label>
          <input
            id="ws-search"
            type="search"
            placeholder="Name, SKU, finish, e.g. mesh or WS-DESK-001"
            value={criteria.query}
            onChange={(event) => onChange({ query: event.target.value })}
          />
        </div>
        <div className="ws-field">
          <label htmlFor="ws-sort">Sort by</label>
          <select
            id="ws-sort"
            value={criteria.sort}
            onChange={(event) => onChange({ sort: event.target.value as SortId })}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="ws-field">
        <span id="ws-category-label" className="ws-field-label">
          Category
        </span>
        <div className="ws-chips" role="group" aria-labelledby="ws-category-label">
          <button
            type="button"
            className={`ws-chip${criteria.categoryId === "all" ? " ws-chip-active" : ""}`}
            aria-pressed={criteria.categoryId === "all"}
            onClick={() => onChange({ categoryId: "all" })}
          >
            All categories
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`ws-chip${criteria.categoryId === category.id ? " ws-chip-active" : ""}`}
              aria-pressed={criteria.categoryId === category.id}
              onClick={() => onChange({ categoryId: category.id as CategoryId })}
            >
              {category.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ws-filters-row">
        <div className="ws-field">
          <label htmlFor="ws-min-price">Min price (₹, excl. GST)</label>
          <input
            id="ws-min-price"
            type="number"
            min={0}
            step={1000}
            placeholder="Any"
            value={criteria.minPriceInr ?? ""}
            onChange={(event) => onChange({ minPriceInr: parsePrice(event.target.value) })}
          />
        </div>
        <div className="ws-field">
          <label htmlFor="ws-max-price">Max price (₹, excl. GST)</label>
          <input
            id="ws-max-price"
            type="number"
            min={0}
            step={1000}
            placeholder={formatInr(200000)}
            value={criteria.maxPriceInr ?? ""}
            onChange={(event) => onChange({ maxPriceInr: parsePrice(event.target.value) })}
          />
        </div>
        <div className="ws-field">
          <label htmlFor="ws-finish">Finish</label>
          <select
            id="ws-finish"
            value={criteria.finish ?? ""}
            onChange={(event) =>
              onChange({ finish: event.target.value === "" ? null : event.target.value })
            }
          >
            <option value="">Any finish</option>
            {finishes.map((finish) => (
              <option key={finish} value={finish}>
                {finish}
              </option>
            ))}
          </select>
        </div>
        <div className="ws-field ws-field-check">
          <label htmlFor="ws-in-stock">
            <input
              id="ws-in-stock"
              type="checkbox"
              checked={criteria.inStockOnly}
              onChange={(event) => onChange({ inStockOnly: event.target.checked })}
            />{" "}
            In stock only
          </label>
        </div>
      </div>

      <div className="ws-filters-foot">
        <p className="ws-result-count" role="status">
          {resultCount} {resultCount === 1 ? "product" : "products"} shown · list prices excl. GST
        </p>
        <button type="button" className="ws-btn ws-btn-ghost ws-btn-small" onClick={onClear}>
          Clear all filters
        </button>
      </div>
    </section>
  );
}
