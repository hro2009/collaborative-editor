import express from 'express'
import cors from 'cors'

const app = express()
app.use(cors())
app.use(express.json())

let version = 0
let doc = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Shared drafts will appear here soon.' }],
    },
  ],
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.get('/document', (_req, res) => {
  res.json({ doc, version })
})

app.get('/steps', (req, res) => {
  const requestedVersion = Number(req.query.version ?? 0)
  if (requestedVersion !== version) {
    res.json({ steps: [], clientIDs: [] })
    return
  }

  res.json({ steps: [], clientIDs: [] })
})

app.post('/steps', (req, res) => {
  const { steps, clientID } = req.body
  if (!Array.isArray(steps) || !clientID) {
    res.status(400).json({ error: 'Invalid payload' })
    return
  }

  version += steps.length
  res.json({ version })
})

const PORT = process.env.PORT || 4000
app.listen(PORT, () => {
  console.log(`API listening on port ${PORT}`)
})
