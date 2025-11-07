import express from 'express'
import cors from 'cors'
import { Step } from 'prosemirror-transform'
import { DocumentInstance } from './document-instance'
import { loadState, saveState } from './persistence'
import { schema } from './schema'

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

const document = new DocumentInstance('default')

loadState()
  .then(data => {
    if (data) {
      document.hydrate(data.doc, data.version, data.steps, data.clientIDs)
    }
  })
  .catch(error => {
    console.warn('Failed to load persisted document:', error)
  })

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: document.getSnapshot().version })
})

app.get('/document', (_req, res) => {
  res.json(document.getSnapshot())
})

app.get('/steps', (req, res) => {
  const version = Number(req.query.version ?? 0)
  const events = document.since(version)
  if (!events) {
    res.status(409).json({ message: 'History no longer available' })
    return
  }
  res.json({
    steps: events.steps.map(step => step.toJSON()),
    clientIDs: events.clientIDs,
  })
})

app.post('/steps', async (req, res) => {
  const { version, steps, clientID } = req.body

  if (!Array.isArray(steps) || typeof clientID !== 'string') {
    res.status(400).json({ error: 'Missing steps or clientID' })
    return
  }

  const parsedSteps = steps.map((step: any) => Step.fromJSON(schema, step))
  const result = document.apply(version, parsedSteps, clientID)

  if (!result) {
    res.status(409).json({ error: 'Version conflict' })
    return
  }

  await saveState(document.serialize())
  res.json(result)
})

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`Collaboration API running on port ${PORT}`)
})
