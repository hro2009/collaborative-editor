import express from 'express'
import cors from 'cors'
import { DocumentInstance } from './document-instance'
import { PersistenceLayer } from './persistence'
import { Step } from 'prosemirror-transform'
import { schema } from './schema'

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

const documentInstance = new DocumentInstance('default')
const persistence = new PersistenceLayer('./data/steps.json')

persistence
  .load(documentInstance)
  .catch(error => console.warn('Failed to load persisted document:', error))

app.get('/api/doc', (_req, res) => {
  const doc = documentInstance.getDocument()
  res.json({ doc: doc.toJSON(), version: documentInstance.getVersion() })
})

app.get('/api/events', (req, res) => {
  const version = Number(req.query.version ?? 0)
  if (Number.isNaN(version) || version < 0) {
    res.status(400).json({ error: 'Invalid version' })
    return
  }

  if (version > documentInstance.getVersion()) {
    res.status(400).json({ error: 'Client ahead of server' })
    return
  }

  const events = documentInstance.getEvents(version)
  if (events === null) {
    res.status(410).json({ error: 'History no longer available' })
    return
  }

  res.json({
    version: documentInstance.getVersion(),
    steps: events.steps.map(step => step.toJSON()),
    clientIDs: events.clientIDs,
  })
})

app.post('/api/events', async (req, res) => {
  const { version, steps: stepJSON, clientID } = req.body

  if (typeof version !== 'number' || version < 0) {
    res.status(400).json({ error: 'Invalid version number' })
    return
  }

  if (!Array.isArray(stepJSON) || !stepJSON.length) {
    res.status(400).json({ error: 'No steps provided' })
    return
  }

  let steps
  try {
    steps = stepJSON.map((json: any) => Step.fromJSON(schema, json))
  } catch (error: any) {
    res.status(400).json({ error: `Failed to parse steps: ${error.message}` })
    return
  }

  try {
    const result = documentInstance.addEvents(version, steps, clientID ?? 'anonymous')

    if (!result) {
      res.status(409).json({ error: 'Version conflict', currentVersion: documentInstance.getVersion() })
      return
    }

    await persistence.save(documentInstance)
    res.json(result)
  } catch (error: any) {
    res.status(400).json({ error: error.message })
  }
})

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`Collaboration API listening on port ${PORT}`)
})
