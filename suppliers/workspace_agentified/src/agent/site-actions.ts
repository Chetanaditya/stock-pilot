/**
 * Local site actions entry (built to dist/site-actions.js).
 *
 * Imports the SAME workspaceService singleton module the React app uses.
 * Because this entry is built in the same Rollup pass as the app, both
 * import one shared core chunk at the same URL — exactly one service
 * instance exists in the page (docs/agentification-compatibility.md).
 */
import { workspaceService } from "../domain/service.js";
import { registerLocalActions } from "./actions-shared.js";
import type { ActionRegistry } from "./actions-shared.js";

export const registerActions = (actions: ActionRegistry): void => {
  registerLocalActions(actions, workspaceService);
};
