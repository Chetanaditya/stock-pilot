/**
 * Peer bridge entry (built to dist/bridge/bridge-actions.js).
 *
 * Runs in a hidden frame on this origin when another agent site (StockPilot)
 * calls the TechSource network. It creates a FRESH service with memory
 * storage: read-only public capabilities only (search, details,
 * availability, comparison, compatibility, quotation calculation, delivery
 * estimate), computed from the catalog data. It never touches the host page,
 * any visitor's quotation draft, or localStorage, and it exposes no writes.
 * It deliberately does NOT import the browser singleton from src/service.ts.
 */
import { createProcurementService } from '../domain/service.ts'
import { createDraftStorage } from '../domain/storage.ts'
import { TEST_BRIDGE_CALLER_ORIGINS, registerBridgeActions, type ActionRegistry } from './actions-shared.ts'

const bridgeService = createProcurementService(createDraftStorage())

export const registerActions = (actions: ActionRegistry): void => {
  registerBridgeActions(actions, bridgeService, TEST_BRIDGE_CALLER_ORIGINS)
}
