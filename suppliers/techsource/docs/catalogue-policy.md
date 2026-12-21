# Catalogue scope

All products, models, brand names, qualifications, inventory, prices and delivery estimates are simulated. The catalogue is for procurement demonstrations only. It issues no binding offers, inventory reservations or purchase orders.

The 50 configurations are distributed as follows.

| Category | SKUs |
| --- | ---: |
| Business laptops | 8 |
| Desktop computers | 6 |
| Monitors and displays | 6 |
| Networking | 6 |
| Storage and memory | 6 |
| Peripherals | 6 |
| Printers and scanners | 4 |
| UPS and power equipment | 4 |
| Docks and connectivity | 4 |

## Identity and measurements

Each configuration has an explicit TS-prefixed SKU and a unique fictional manufacturer part number. Never reassign an existing SKU to a different configuration. Every row has demonstration set to true. The only brand is CircuitVale Demo. Products with 36 months of coverage have on-site demo service. Products with 12 or 24 months have return-to-base coverage.

The field registry defines inches for screen diagonals, pixels for width and height, Hz for refresh, GB for capacities, Mbps for port rates, W for power, VA for UPS ratings, ppm for page throughput and counts for ports. A zero PoE or charging value means that feature is absent. No implicit unit conversion is performed on free text. Model and SKU searches ignore punctuation and case. Query tokens use AND matching across searchable attributes. Structured numeric filters require exact values in canonical units. Comparisons align attribute keys for distinct products in one category, preserving the caller's column order.

## Quantity and availability

| Products | Minimum | Pack multiple | Maximum per SKU |
| --- | ---: | ---: | ---: |
| Peripherals | 5 | 5 | 1,000 |
| Docks and connectivity | 2 | 2 | 1,000 |
| All others | 1 | 1 | 200 |

Trim outside whitespace. Accept unsigned decimal digits, including leading zeroes, or a nonnegative safe integer. Reject blank, signed, scientific and fractional strings. Numeric callers must pass actual integers. Once a client converts scientific notation to a number, its original spelling is lost. Send text fields as strings.

Validate each addition and the cumulative quantity. Setting an existing line to zero removes it and keeps its zone. Zero cannot add a line. Clearing a draft removes the zone too. A quote has one line per SKU. Simulations reject duplicate lines. Restoring a saved draft keeps the first valid occurrence of each SKU.

Quoting never decrements stock. If all units are on hand, the wait is zero. Positive stock below demand is partial fulfilment even for a large shortfall. Zero stock is backorder. Report immediate and remaining units separately. Null replenishment days means no known estimate for a shortfall. All catalogue products may be quoted up to their commercial maximum regardless of stock.

## Money and volume tiers

Catalogue authoring uses whole INR per unit, converted once to integer paise. All calculations and returned amounts use paise. The highest qualifying tier applies to the entire line. Different SKUs never pool quantities. One basis point is 0.01 percentage points.

| Units per SKU | Discount |
| --- | ---: |
| 1–9 | 0% |
| 10–24 | 2% |
| 25–49 | 4% |
| 50–99 | 6% |
| 100 and above | 8% |

Round the extended line discount once to the nearest paise, half up. Subtract summed discounts from summed list amounts. No stacked discounts or intermediate unit rounding. Totals exclude GST. No tax calculation or quote expiry is simulated. Prices are recalculated at restoration and are never frozen in a draft.

## Delivery

| Demo zone | Flat fee | Transit days |
| --- | ---: | ---: |
| metro | ₹250 | 2 |
| regional | ₹500 | 4 |
| national | ₹950 | 7 |

One shipment per quote. Delivery is free at a discounted subtotal of ₹100,000 or more. A nonempty quote without a selected zone has unknown shipping and total even above the threshold. An empty quote has zero fees and total, with no delivery date. Otherwise add the fee to the discounted subtotal. Full-order delivery days equal the slowest outstanding replenishment plus transit in calendar days. If any outstanding wait is unknown, the overall estimate is null. Zones are illustrative labels with no geographic lookup.

## Compatibility evidence

Explicit qualifiedHosts entries describe fictional, tested component or dock pairings. Only these qualify as compatible. For direct video connections, the listed output and monitor input are the exhaustive demo interfaces. None or different interfaces are incompatible for this direct connection. No conversion cable, adapter or alternate mode is presumed. Matching interfaces alone do not establish supported display modes. Missing qualifications and all other cases are unverified. The result describes the given pair and scope only.
