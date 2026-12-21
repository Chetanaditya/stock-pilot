import type { CategoryId } from '../data/categories.ts'

export type Sku = `TS-${string}-${string}`

// The same field definitions drive static types, catalogue checks and display units.
const computer = { cpu: 'text', ramGB: 'GB', storageGB: 'GB', videoOutput: 'text' } as const
export const fields = {
  laptops: { ...computer, screenInches: 'in' },
  desktops: { ...computer, formFactor: 'text' },
  monitors: { screenInches: 'in', widthPx: 'px', heightPx: 'px', refreshHz: 'Hz', videoInput: 'text' },
  networking: { kind: 'text', ports: 'count', speedMbps: 'Mbps', poeW: 'W' },
  'storage-memory': { kind: 'text', capacityGB: 'GB', connector: 'text', formFactor: 'text' },
  peripherals: { kind: 'text', connector: 'text' },
  'printers-scanners': { kind: 'text', pagesPerMinute: 'ppm', connector: 'text' },
  'ups-power': { ratingVA: 'VA', outputW: 'W' },
  'docks-connectivity': { kind: 'text', host: 'text', videoOutput: 'text', chargingW: 'W' },
} as const satisfies Record<CategoryId, Record<string, string>>

export type Specs<C extends CategoryId> = {
  readonly [K in keyof typeof fields[C]]: typeof fields[C][K] extends 'text' ? string : number
}

export interface Inventory {
  readonly onHand: number
  readonly replenishmentDays: number | null
}

export interface Warranty {
  readonly months: number
  readonly coverage: 'return-to-base' | 'on-site'
}

export interface CommercialPolicy {
  readonly unitPaise: number
  readonly minimum: number
  readonly pack: number
  readonly maximum: number
}

interface ProductIdentity {
  readonly demonstration: true
  readonly model: string
  readonly inventory: Inventory
  readonly warranty: Warranty
  readonly terms: CommercialPolicy
  // Explicit demo qualification records. Missing pairs have unknown compatibility.
  readonly qualifiedHosts?: readonly Sku[]
  readonly sku: Sku
  readonly name: string
  readonly brand: string
  readonly manufacturerPartNumber: string
}

export type Product = {
  [C in CategoryId]: ProductIdentity & { readonly category: C; readonly specs: Specs<C> }
}[CategoryId]

// Draft references only. Prices, availability and customer details never belong here.
export interface DraftLine {
  readonly sku: Sku
  readonly quantity: number
}

export interface QuoteDraft {
  readonly lines: readonly DraftLine[]
  readonly zoneId: string | null
}

export interface TechSourceState {
  readonly revision: number
  readonly draft: QuoteDraft
}

export interface DraftStorage {
  read(): unknown
  write(draft: QuoteDraft): void
  clear(): void
}

export interface TechSourceService {
  getSnapshot(): TechSourceState
  subscribe(listener: () => void): () => void
  clearDraft(): void
}
