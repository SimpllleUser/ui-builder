import { collectReferences, parseFormula, pathsOverlap, type FunctionRegistry } from '../formula'
import { EntityKind, entitiesOf, TriggerKind, type FlowSchema } from './schema'

/** Something that runs by itself: a computation or a reaction. */
interface GraphNode {
  name: string
  /** Paths whose change makes it run. */
  reads: string[][]
  /** Paths it changes. */
  writes: string[][]
}

function graphNodes(schema: FlowSchema, registry: FunctionRegistry): GraphNode[] {
  const computations = entitiesOf(schema, EntityKind.Computation).map(({ name, formula }) => ({
    name,
    reads: collectReferences(parseFormula(formula, registry)).map(reference => reference.path),
    writes: [[name]],
  }))
  const reactions = entitiesOf(schema, EntityKind.Action).flatMap(({ name, trigger, steps }) =>
    trigger.kind === TriggerKind.Change
      ? [{ name, reads: [trigger.path.split('.')], writes: steps.map(step => step.target.split('.')) }]
      : [],
  )
  return [...computations, ...reactions]
}

const triggers = (from: GraphNode, to: GraphNode) =>
  from.writes.some(written => to.reads.some(read => pathsOverlap(written, read)))

/** The names along a dependency cycle, or null. Expects every formula to be readable. */
export function findCycle(schema: FlowSchema, registry: FunctionRegistry): string[] | null {
  const nodes = graphNodes(schema, registry)
  const done = new Set<GraphNode>()
  const trail: GraphNode[] = []
  const visit = (node: GraphNode): string[] | null => {
    const seen = trail.indexOf(node)
    if (seen >= 0) return [...trail.slice(seen), node].map(item => item.name)
    if (done.has(node)) return null
    trail.push(node)
    for (const next of nodes.filter(candidate => triggers(node, candidate))) {
      const cycle = visit(next)
      if (cycle) return cycle
    }
    trail.pop()
    done.add(node)
    return null
  }
  for (const node of nodes) {
    const cycle = visit(node)
    if (cycle) return cycle
  }
  return null
}
