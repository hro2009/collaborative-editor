import { Step, Transform } from 'prosemirror-transform'
import { schema } from './schema'

export class DocumentInstance {
  private doc = schema.node('doc', null, [schema.node('paragraph', null, [])])
  private version = 0
  private history: Step[] = []
  private clients: string[] = []

  getSnapshot() {
    return { doc: this.doc.toJSON(), version: this.version }
  }

  apply(version: number, steps: Step[], clientID: string) {
    if (version !== this.version) {
      return null
    }

    const transform = new Transform(this.doc)

    for (const step of steps) {
      const result = transform.step(step)
      if (!result.doc) {
        return null
      }
    }

    this.doc = transform.doc
    this.version += steps.length
    this.history = this.history.concat(steps)
    this.clients = this.clients.concat(Array(steps.length).fill(clientID))

    if (this.history.length > 5000) {
      const trim = this.history.length - 5000
      this.history = this.history.slice(trim)
      this.clients = this.clients.slice(trim)
    }

    return { version: this.version }
  }

  since(version: number) {
    if (version > this.version) {
      return null
    }

    const offset = this.version - version
    if (offset === 0) {
      return { steps: [], clientIDs: [] }
    }

    const start = this.history.length - offset
    return {
      steps: this.history.slice(start),
      clientIDs: this.clients.slice(start),
    }
  }

  hydrate(docJSON: any, version: number, steps: any[], clientIDs: string[]) {
    this.doc = schema.nodeFromJSON(docJSON)
    this.version = version
    this.history = steps.map(step => Step.fromJSON(schema, step))
    this.clients = clientIDs
  }

  serialize() {
    return {
      doc: this.doc.toJSON(),
      version: this.version,
      steps: this.history.map(step => step.toJSON()),
      clientIDs: this.clients,
    }
  }
}
