import type { CategoryId } from '../data/categories.ts'

export type Sku = `TS-${string}-${string}`

export interface Product {
  readonly sku: Sku
  readonly category: CategoryId
  readonly name: string
  readonly brand: string
  readonly manufacturerPartNumber: string
}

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
