import { ScriptLevel } from '../../../entities/ui-node'

/**
 * The level to show once another element is selected. The panel follows the selection to the element's own code,
 * except while the open script has unapplied text: leaving it would hide what the person is in the middle of.
 */
export function levelOnSelection(current: ScriptLevel, hasUnappliedText: boolean): ScriptLevel {
  return hasUnappliedText ? current : ScriptLevel.Element
}
