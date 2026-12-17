# Catalogue scope

Phase 1 declares nine category identifiers in `src/data/categories.ts`. No SKU is offered. The synthetic identifier in test fixtures serves only to exercise the storage boundary.

The proposed Phase 2 demonstration dataset totals 50 sellable configurations.

| Category | Target |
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

Use a unique, stable TS-prefixed SKU per configuration. Define typed category specifications with canonical units and explicit unknowns. Mark illustrative prices and inventory as demonstration data. Confirm order limits, pack sizes, tier thresholds, delivery rules, tax presentation and compatibility evidence before implementing commercial calculations. Do not infer compatibility from missing specifications.
