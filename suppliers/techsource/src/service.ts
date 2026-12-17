import { createTechSourceService } from './domain/service.ts'
import { createDraftStorage } from './domain/storage.ts'

// The empty foundation has no approved SKUs or delivery zones yet.
export const techSourceService = createTechSourceService(
  createDraftStorage(() => window.localStorage),
  { acceptsLine: () => false, acceptsZone: () => false },
)
