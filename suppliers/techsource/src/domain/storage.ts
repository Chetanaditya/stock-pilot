import type { DraftStorage, QuoteDraft } from './types.ts'

export const draftKey = 'techsource-quote-draft-v1'

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function createDraftStorage(getStore?: () => KeyValueStore): DraftStorage {
  let memory: string | null = null
  let persistent = getStore

  return {
    read() {
      try {
        if (persistent) memory = persistent().getItem(draftKey)
      } catch {
        persistent = undefined
      }
      try {
        return memory === null ? null : JSON.parse(memory) as unknown
      } catch {
        return null
      }
    },
    write(draft: QuoteDraft) {
      memory = JSON.stringify({
        lines: draft.lines.map(({ sku, quantity }) => ({ sku, quantity })),
        zoneId: draft.zoneId,
      })
      try {
        persistent?.().setItem(draftKey, memory)
      } catch {
        // Keep this session in memory so stale persisted data cannot replace it.
        persistent = undefined
      }
    },
    clear() {
      memory = null
      try {
        getStore?.().removeItem(draftKey)
      } catch {
        persistent = undefined
      }
    },
  }
}
