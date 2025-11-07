import { describe, it, expect, beforeEach } from 'vitest'
import { DocumentInstance } from './document-instance.js'
import { Step } from 'prosemirror-transform'
import { schema } from './schema.js'

describe('DocumentInstance', () => {
  let instance: DocumentInstance

  beforeEach(() => {
    instance = new DocumentInstance('test')
  })

  describe('getVersion', () => {
    it('should return 0 for new instance', () => {
      expect(instance.getVersion()).toBe(0)
    })
  })

  describe('addEvents', () => {
    it('should return null when version conflicts', () => {
      const currentDoc = instance.getDocument()
      const step = Step.fromJSON(
        schema,
        JSON.parse(JSON.stringify(Step.fromJSON(schema, { stepType: 'replace', from: 0, to: 0, slice: { content: [] } })))
      )

      const result = instance.addEvents(1, [step as any], 'client-2')

      expect(result).toBeNull()
    })

    it('should return null when client version is ahead', () => {
      const step = {
        stepType: 'replace',
        from: 0,
        to: 0,
        slice: { content: [] },
      } as any

      const result = instance.addEvents(5, [step], 'client-1')

      expect(result).toBeNull()
    })

    it('should reject negative version', () => {
      const step = {
        stepType: 'replace',
        from: 0,
        to: 0,
        slice: { content: [] },
      } as any

      expect(() => instance.addEvents(-1, [step], 'client-1')).toThrow('Invalid version')
    })
  })

  describe('getEvents', () => {
    it('should return empty steps for current version', () => {
      const events = instance.getEvents(0)

      expect(events).not.toBeNull()
      expect(events?.steps.length).toBe(0)
      expect(events?.clientIDs.length).toBe(0)
    })

    it('should throw error for invalid version', () => {
      expect(() => instance.getEvents(-1)).toThrow('Invalid version')
      expect(() => instance.getEvents(100)).toThrow('Invalid version')
    })
  })
})

