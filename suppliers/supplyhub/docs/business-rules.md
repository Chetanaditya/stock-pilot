# Commercial policy

All prices, discounts, fees and totals are INR excluding GST. No tax is calculated. Each sale pack contains units measured by the SKU, including grams or millilitres where appropriate. A case is an exact number of packs. Purchase in whole packs only. Unit conversion rounds upward to enough packs. The returned units value represents purchased contents. Conversions accept nonnegative integer counts up to one billion and do not place lines in a draft.

## Pricing

- Each of 48 unique SKUs can have one committed line of 1–999 packs. Merge duplicates before checking the cumulative maximum and pricing. Canonical text uses unsigned decimal digits with no leading zero, whitespace, exponent or fractions. Pass raw strings from form controls. Once parsed as a JavaScript number, alternate spellings of the same integer cannot be distinguished. Numeric callers must supply safe integers. Zero never deletes a line.
- Compute complete cases by floor division. Below one case there is no discount. At one, three and six complete cases the rate becomes 5%, 10% and 15% respectively. Apply one tier to the entire SKU line, including loose packs. No stacking or pooling across products.
- Multiply pack paise by quantity, then subtract floor((gross paise × discount basis points + 5000) / 10000). Round the discount once, half-up. Sum net lines and add freight. Never use rounded display rates in calculations.
- Whole-line rates can reduce the payable amount at thresholds. For SH-PP-001, 29 packs cost ₹7,438.50 and 30 cost ₹7,267.50 before freight.

## Inventory and delivery

availablePacks is a recorded demonstration count of complete packs. immediatePacks is the lesser of demand and that count. shortfallPacks is the difference. Full coverage means IN_STOCK with zero delay. Positive but insufficient stock means PARTIAL_STOCK. With none available, known replenishment means BACKORDER and unknown means UNAVAILABLE. A null delay on any shortfall prevents a complete delivery estimate even when part is available. A known restock is assumed to cover the full shortage. No draft reserves inventory.

| Zone | Business days after availability | Fee ex. GST | Free at net merchandise ex. GST |
|---|---|---|---|
| local | 1–2 | ₹150 | ₹5,000 |
| regional | 3–5 | ₹350 | ₹10,000 |
| national | 5–8 | ₹650 | ₹15,000 |

Free delivery includes equality. Parallel restocking adds only the longest delay to transit. No split delivery, dates or holiday calculations. Empty quotes have zero freight. Nonempty quotes without a zone have a null fee and total. Unknown replenishment permits pricing but leaves businessDays null. Validate stock independently of pricing.

## Reference calculations

A. SH-PP-001 at 13 packs gives ₹3,705 gross less ₹185.25 discount plus ₹150 local delivery, or ₹3,669.75.

B. For 4, 5, 14, 15, 29 and 30 packs of the same paper the merchandise totals are ₹1,140, ₹1,353.75, ₹3,790.50, ₹3,847.50, ₹7,438.50 and ₹7,267.50.

C. SH-PP-001 × 15, SH-ST-001 × 20, SH-PA-001 × 10 and SH-HK-006 × 10 give ₹12,475 gross less ₹837.50. Regional shipping is free at ₹11,637.50. Four days for bin liners plus transit gives 7–9 business days.
