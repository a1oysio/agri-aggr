import seriesUtils from './serieUtils'

/**
 * Close a bar for an indicator: push the bar's output into function windows
 * and shift the history of persistent variables.
 *
 * A bar that was never quoted (isGap, a week without a bulletin) is skipped:
 * indicator windows count the observations that exist, never calendar weeks, and
 * a missing week must not repeat the last value (agri rule 3.5, no implicit fill).
 */
export function advanceIndicatorState(
  data: { functions: any[]; variables: any[] },
  isGap = false
) {
  if (isGap) {
    return
  }

  for (let f = 0; f < data.functions.length; f++) {
    const instruction = data.functions[f]

    if (typeof seriesUtils[instruction.name].next === 'function') {
      seriesUtils[instruction.name].next(instruction)
    }
  }

  for (let v = 0; v < data.variables.length; v++) {
    const instruction = data.variables[v]

    if (instruction.length > 1) {
      instruction.state.unshift(instruction.state[0])

      if (instruction.state.length > instruction.length) {
        instruction.state.pop()
      }
    }
  }
}
