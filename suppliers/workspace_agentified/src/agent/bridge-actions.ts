/**
 * Peer bridge entry (built to dist/bridge/bridge-actions.js).
 *
 * Runs in a hidden frame on this origin when another agent site (StockPilot)
 * calls the WorkSpace network. It creates a FRESH service with memory
 * storage: read-only public capabilities only (search, details,
 * availability, quotation calculation, delivery estimate), computed from
 * the catalog data. It never touches the host page, any visitor's quote
 * draft, or localStorage, and it exposes no writes.
 */
import { createMemoryStorage, createWorkspaceService } from "../domain/service.js";
import { TEST_BRIDGE_CALLER_ORIGINS, registerBridgeActions } from "./actions-shared.js";
import type { ActionRegistry } from "./actions-shared.js";

const bridgeService = createWorkspaceService({ storage: createMemoryStorage() });

export const registerActions = (actions: ActionRegistry): void => {
  registerBridgeActions(actions, bridgeService, TEST_BRIDGE_CALLER_ORIGINS);
};
