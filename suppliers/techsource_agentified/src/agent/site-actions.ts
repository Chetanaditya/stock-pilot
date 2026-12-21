/**
 * Local site actions entry (built to dist/site-actions.js).
 *
 * Imports the SAME techSourceService singleton module the React app uses.
 * Because this entry is built in the same Rollup pass as the app, both
 * import one shared core chunk at the same URL — exactly one service
 * instance exists in the page.
 */
import { techSourceService } from '../service.ts'
import { registerLocalActions, type ActionRegistry } from './actions-shared.ts'

export const registerActions = (actions: ActionRegistry): void => {
  registerLocalActions(actions, techSourceService)
}
