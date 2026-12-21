import type { DraftPolicy } from '../../src/domain/service.ts'
import type { QuoteDraft } from '../../src/domain/types.ts'

export const fixture = {
  lines: [{ sku: 'TS-TEST-001', quantity: 2 }],
  zoneId: 'test-zone',
} as const satisfies QuoteDraft

export const policy: DraftPolicy = {
  acceptsLine: (sku, quantity) => sku === 'TS-TEST-001' && quantity <= 4,
  acceptsZone: id => id === 'test-zone',
}
