import { createProcurementService } from './domain/service.ts'
import { createDraftStorage } from './domain/storage.ts'

export const techSourceService = createProcurementService(
  createDraftStorage(() => window.localStorage),
)
