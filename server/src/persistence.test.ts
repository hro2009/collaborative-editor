import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { PersistenceLayer } from './persistence.js'
import { DocumentInstance } from './document-instance.js'

describe('PersistenceLayer', () => {
  const testFilePath = './test-data/steps-test.json'
  let persistence: PersistenceLayer
  let instance: DocumentInstance

  beforeEach(() => {
    persistence = new PersistenceLayer(testFilePath)
    instance = new DocumentInstance('test')
  })

  afterEach(async () => {
    try {
      await fs.unlink(testFilePath).catch(() => {})
      await fs.rmdir('./test-data').catch(() => {})
    } catch {
      // Ignore cleanup errors
    }
  })

  describe('save', () => {
    it('should save document instance to file', async () => {
      await persistence.save(instance)

      const fileExists = await fs
        .access(testFilePath)
        .then(() => true)
        .catch(() => false)

      expect(fileExists).toBe(true)
    })

    it('should save valid JSON structure', async () => {
      await persistence.save(instance)

      const data = await fs.readFile(testFilePath, 'utf-8')
      const json = JSON.parse(data)

      expect(json).toHaveProperty('id')
      expect(json).toHaveProperty('doc')
      expect(json).toHaveProperty('version')
      expect(json).toHaveProperty('steps')
      expect(json).toHaveProperty('clientIDs')
    })
  })

  describe('load', () => {
    it('should load document from saved file', async () => {
      await persistence.save(instance)
      const newInstance = new DocumentInstance('test')
      await persistence.load(newInstance)

      expect(newInstance.getVersion()).toBe(instance.getVersion())
    })

    it('should handle missing file gracefully', async () => {
      const missingFilePersistence = new PersistenceLayer('./test-data/missing.json')
      await missingFilePersistence.load(instance)

      expect(instance.getVersion()).toBe(0)
    })

    it('should handle corrupted JSON gracefully', async () => {
      await fs.mkdir('./test-data', { recursive: true })
      await fs.writeFile(testFilePath, 'invalid json {')

      await persistence.load(instance)

      expect(instance.getVersion()).toBe(0)
    })

    it('should handle empty file gracefully', async () => {
      await fs.mkdir('./test-data', { recursive: true })
      await fs.writeFile(testFilePath, '')

      await persistence.load(instance)

      expect(instance.getVersion()).toBe(0)
    })
  })
})

