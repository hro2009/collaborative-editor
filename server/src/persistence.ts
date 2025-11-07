import { promises as fs } from 'fs'
import { dirname } from 'path'
import { fileURLToPath } from 'url'
import { DocumentInstance } from './document-instance.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export class PersistenceLayer {
  private filePath: string

  constructor(filePath: string) {
    this.filePath = filePath
  }

  async load(documentInstance: DocumentInstance): Promise<void> {
    try {
      const dir = dirname(this.filePath)
      await fs.mkdir(dir, { recursive: true })
      const data = await fs.readFile(this.filePath, 'utf-8')

      if (!data || !data.trim()) {
        return
      }

      let json
      try {
        json = JSON.parse(data)
      } catch (parseError: any) {
        console.error(`JSON parse error: ${parseError.message}`)
        try {
          const backupPath = this.filePath + '.corrupted.' + Date.now()
          await fs.writeFile(backupPath, data, 'utf-8')
        } catch (backupError) {
          console.error('Failed to backup corrupted file:', backupError)
        }
        return
      }

      if (!json || typeof json !== 'object') {
        return
      }

      if (json.doc) {
        try {
          documentInstance.loadFromJSON(json)
          console.log(`Loaded document from ${this.filePath}`)
        } catch (loadError: any) {
          console.error(`Error loading document from JSON: ${loadError.message}`)
        }
      }
    } catch (error: any) {
      if (error.code !== 'ENOENT') {
        console.error(`Error loading persisted state from ${this.filePath}:`, error.message)
      }
    }
  }

  async save(documentInstance: DocumentInstance): Promise<void> {
    try {
      const dir = dirname(this.filePath)
      await fs.mkdir(dir, { recursive: true })
      const tempPath = this.filePath + '.tmp'
      const json = JSON.stringify(documentInstance.toJSON(), null, 2)
      await fs.writeFile(tempPath, json, 'utf-8')
      await fs.rename(tempPath, this.filePath)
    } catch (error) {
      console.error('Error saving persisted state:', error)
      throw error
    }
  }
}
