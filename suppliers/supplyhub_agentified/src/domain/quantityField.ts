import { count } from '../counts.ts'
import { parsePacks } from './pricing.ts'
import type { Draft } from './storage.ts'
import { MAX_PACKS } from './types.ts'

export interface Edit {
  text:string
  revision:number
}

// Only transient text belongs in React state. Idle controls follow the live draft.
export function quantityField(draft:Draft, sku:string, mode:'add'|'edit', edit:Edit|null) {
  const committed = draft.lines.find(line=>line.sku===sku)?.quantityPacks ?? 0
  const adding = mode === 'add'
  const remaining = MAX_PACKS - committed
  const text = edit?.text ?? (adding ? (remaining ? '1' : '') : (committed ? String(committed) : ''))
  const parsed = parsePacks(text)
  const conflict = edit !== null && edit.revision !== draft.revision
  const atLimit = adding && remaining === 0
  let error:string|null = null
  if (conflict) error = 'Quotation changed. Review the latest quantity.'
  else if (!adding && !committed) error = 'Line no longer in the quotation.'
  else if (atLimit) error = 'Maximum 999 packs already in quotation.'
  else if (!parsed.ok) error = parsed.reason
  else if (adding && parsed.data > remaining) error = 'Only '+count(remaining,'more pack')+' can be added.'
  const projectedPacks = !error && parsed.ok ? parsed.data + (adding ? committed : 0) : null
  return {text,committed,remaining,atLimit,conflict,error,projectedPacks}
}
