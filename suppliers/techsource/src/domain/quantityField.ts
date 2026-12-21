import type { CommercialPolicy } from './types.ts'
import { parseQuantityInput, quantityError } from './validation.ts'

export const PLAIN_QUANTITY_MESSAGE = 'Enter a plain unsigned whole number.'

export interface QuantityFieldInput {
  terms: CommercialPolicy
  mode: 'add' | 'edit'
  /** Edit mode: the committed line quantity. Add mode: the already-quoted quantity. */
  committed: number
  /** Committed quantity captured when the active edit began (edit mode only). */
  base: number
  /** Transient field text, or null while the field is idle (untouched). */
  text: string | null
}

export interface QuantityFieldState {
  /** Idle fields bind to committed state; active edits show their transient text. */
  display: string
  quantity: number | null
  /** Edit mode: committed quantity changed under an active edit diverging from base. */
  conflict: boolean
  /** Add mode: the committed quantity already equals the per-SKU maximum. */
  atLimit: boolean
  /** Remaining capacity against the per-SKU maximum, based on committed state. */
  remaining: number
  error: string | null
  /** Edit mode with quantity 0: submitting removes the line. */
  remove: boolean
  /** Line total the field currently projects (edit: quantity; add: committed + quantity). */
  projectedTotal: number
  /** Whether the projected total satisfies pack/min/max and may be priced as a preview. */
  previewValid: boolean
}

// Derives everything the quantity field renders from committed service state plus
// transient edit text. Idle (text === null) fields follow committed state, so an
// external update can never be overwritten by a stale untouched field (TS-001).
// Untouched add fields are not validated against committed state, so a successful
// addition never flags the next hypothetical addition as an error (TS-002).
export function resolveQuantityField(input: QuantityFieldInput): QuantityFieldState {
  const { terms, mode, committed, base, text } = input
  const display = text ?? String(mode === 'edit' ? committed : terms.minimum)
  const quantity = parseQuantityInput(display)
  const projectedTotal = quantity === null ? committed
    : mode === 'edit' ? quantity : committed + quantity
  const atLimit = mode === 'add' && committed >= terms.maximum
  const conflict = mode === 'edit' && text !== null && base !== committed && quantity !== committed
  const remove = mode === 'edit' && quantity === 0
  let error: string | null = null
  if (!conflict && !atLimit) {
    if (quantity === null) error = text !== null ? PLAIN_QUANTITY_MESSAGE : null
    else if (mode === 'add' && text === null) error = null
    else if (!remove) error = quantityError(terms, quantity) ??
      (mode === 'add' ? quantityError(terms, projectedTotal) : null)
  }
  return {
    display, quantity, conflict, atLimit,
    remaining: Math.max(0, terms.maximum - committed),
    error, remove, projectedTotal,
    previewValid: quantity !== null && quantityError(terms, projectedTotal) === null,
  }
}

// Index of the neighbouring line control to focus after a removal, or null when
// no lines remain (focus then falls back to the dialog Close control) (TS-003).
export function focusTargetAfterRemoval(linesAfter: number, removedIndex: number): number | null {
  if (linesAfter < 1) return null
  return Math.min(Math.max(0, removedIndex), linesAfter - 1)
}
