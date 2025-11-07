import { Step, Transform } from 'prosemirror-transform'
import { schema } from './schema.js'

const MAX_STEP_HISTORY = 10000

export class DocumentInstance {
  private id: string
  private doc: any
  private version: number = 0
  private steps: Step[] = []
  private clientIDs: string[] = []

  constructor(id: string) {
    this.id = id
    try {
      this.doc = schema.node('doc', null, [
        schema.node('paragraph', null, [schema.text('Start writing your essay here...')]),
      ])
    } catch (error: any) {
      console.error('Error creating initial document:', error)
      this.doc = schema.node('doc', null, [schema.node('paragraph', null, [])])
    }
  }

  getDocument(): any {
    return this.doc
  }

  getVersion(): number {
    return this.version
  }

  /**
   * Add events (steps) to the document instance
   * Returns null if there's a version conflict, otherwise returns the new version
   */
  addEvents(version: number, steps: Step[], clientID: string): { version: number } | null {
    if (version < 0) {
      const error: any = new Error(`Invalid version ${version}: version must be non-negative`)
      error.status = 400
      throw error
    }

    if (version > this.version) {
      return null
    }

    if (version !== this.version) {
      return null
    }

    let transform = new Transform(this.doc)

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]
      try {
        if (!transform.doc || !transform.doc.type || transform.doc.type.name !== 'doc') {
          throw new Error('Document structure is invalid')
        }

        const docSize = transform.doc.content.size
        const stepJSON = step.toJSON()

        if (
          stepJSON.stepType === 'replace' ||
          stepJSON.stepType === 'addMark' ||
          stepJSON.stepType === 'removeMark'
        ) {
          const from = stepJSON.from || 0
          const to = stepJSON.to || from

          if (from < 0 || to < 0 || from > docSize || to > docSize || from > to) {
            return null
          }
        }

        transform.step(step)
      } catch (applyError: any) {
        if (
          applyError.message &&
          applyError.message.includes('Position') &&
          applyError.message.includes('out of range')
        ) {
          return null
        }

        if (applyError.message && applyError.message.includes('Inconsistent open depths')) {
          return null
        }

        throw new Error(`Failed to apply step ${i}: ${applyError.message}`)
      }
    }

    const doc = transform.doc
    this.doc = doc
    this.version += steps.length
    this.steps = this.steps.concat(steps)
    this.clientIDs = this.clientIDs.concat(Array(steps.length).fill(clientID))

    if (this.steps.length > MAX_STEP_HISTORY) {
      const trimStart = this.steps.length - MAX_STEP_HISTORY
      this.steps = this.steps.slice(trimStart)
      this.clientIDs = this.clientIDs.slice(trimStart)
    }

    return { version: this.version }
  }

  /**
   * Get events since a given version
   * Returns null if version is too old (history no longer available)
   */
  getEvents(version: number): { steps: Step[]; clientIDs: string[] } | null {
    if (version < 0 || version > this.version) {
      const error: any = new Error(`Invalid version ${version}`)
      error.status = 400
      throw error
    }

    const stepsSinceVersion = this.version - version

    if (stepsSinceVersion > this.steps.length) {
      return null
    }

    const startIndex = this.steps.length - stepsSinceVersion
    const steps = this.steps.slice(startIndex)
    const clientIDs = this.clientIDs.slice(startIndex)

    return { steps, clientIDs }
  }

  /**
   * Load document state from persisted data
   */
  loadFromJSON(data: any) {
    try {
      if (data.doc) {
        this.doc = schema.nodeFromJSON(data.doc)
      }
      if (typeof data.version === 'number') {
        this.version = data.version
      }
      if (Array.isArray(data.steps)) {
        this.steps = []
        for (const json of data.steps) {
          try {
            const step = Step.fromJSON(schema, json)
            this.steps.push(step)
          } catch (error: any) {
            console.error('Error loading step from persistence:', error)
          }
        }
      }
      if (Array.isArray(data.clientIDs)) {
        this.clientIDs = data.clientIDs.slice(0, this.steps.length)
      }
    } catch (error: any) {
      console.error('Error loading document from JSON:', error)
      this.doc = schema.node('doc', null, [schema.node('paragraph', null, [])])
      this.version = 0
      this.steps = []
      this.clientIDs = []
    }
  }

  /**
   * Get document state as JSON for persistence
   */
  toJSON(): any {
    return {
      id: this.id,
      doc: this.doc.toJSON(),
      version: this.version,
      steps: this.steps.map(step => step.toJSON()),
      clientIDs: this.clientIDs,
    }
  }
}
