import express from 'express'
import cors from 'cors'
import { join } from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import { DocumentInstance } from './document-instance.js'
import { PersistenceLayer } from './persistence.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const app = express()
const PORT = process.env.PORT || 4000

app.use(cors())
app.use(express.json())

const documentInstance = new DocumentInstance('default')
const persistence = new PersistenceLayer('./data/steps.json')

async function initialize() {
  try {
    console.log('Initializing server...')
    console.log('Loading persisted document state...')

    await persistence.load(documentInstance)

    const version = documentInstance.getVersion()
    const doc = documentInstance.getDocument()
    const docSize = doc.content.size || 0

    console.log(`Document loaded successfully:`)
    console.log(`  - Version: ${version}`)
    console.log(`  - Document size: ${docSize} characters`)

    setInterval(async () => {
      try {
        await persistence.save(documentInstance)
      } catch (error) {
        console.error('Error in periodic save:', error)
      }
    }, 10000)

    console.log('Server initialization complete!')
  } catch (error) {
    console.error('Failed to initialize server:', error)
    throw error
  }
}

app.get('/api/doc', (req, res) => {
  try {
    const doc = documentInstance.getDocument()
    const version = documentInstance.getVersion()

    res.json({
      doc: doc.toJSON(),
      version,
    })
  } catch (error: any) {
    console.error('Error getting document:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

app.get('/api/events', async (req, res) => {
  try {
    const version = parseInt(req.query.version as string, 10)

    if (isNaN(version) || version < 0) {
      return res.status(400).json({ error: 'Invalid version number' })
    }

    const currentVersion = documentInstance.getVersion()
    if (version > currentVersion) {
      return res.status(400).json({ error: 'Invalid version: version is greater than current' })
    }

    const events = documentInstance.getEvents(version)

    if (events === null) {
      return res.status(410).json({ error: 'History no longer available' })
    }

    const response = {
      version: currentVersion,
      steps: events.steps.length > 0 ? events.steps.map(step => step.toJSON()) : [],
      clientIDs: events.clientIDs.length > 0 ? events.clientIDs : [],
    }

    if (events.steps.length > 0) {
      console.log(
        `Sending ${events.steps.length} steps to client (version ${version} -> ${currentVersion})`
      )
    }

    res.json(response)
  } catch (error: any) {
    console.error('Error getting events:', error)
    res.status(500).json({ error: 'Internal server error' })
  }
})

app.post('/api/events', async (req, res) => {
  try {
    const { version, steps: stepJSONs, clientID } = req.body

    console.log('Received POST /api/events:', { version, stepsCount: stepJSONs?.length, clientID })

    if (typeof version !== 'number' || version < 0) {
      return res.status(400).json({ error: 'Invalid version number' })
    }

    if (!Array.isArray(stepJSONs)) {
      return res.status(400).json({ error: 'Steps must be an array' })
    }

    if (stepJSONs.length === 0) {
      return res.status(400).json({ error: 'Steps array is empty' })
    }

    const { Step } = await import('prosemirror-transform')
    const { schema } = await import('./schema.js')

    let steps
    try {
      steps = stepJSONs.map((json: any) => {
        try {
          const step = Step.fromJSON(schema, json)
          if (!step) {
            throw new Error('Step.fromJSON returned null')
          }
          return step
        } catch (err: any) {
          throw new Error(`Failed to parse step: ${err.message}`)
        }
      })
    } catch (parseError: any) {
      console.error('Error parsing steps:', parseError)
      return res.status(400).json({ error: `Failed to parse steps: ${parseError.message}` })
    }

    let result
    try {
      result = documentInstance.addEvents(version, steps, clientID || 'unknown')
    } catch (applyError: any) {
      console.error('Error applying steps:', applyError)
      if (applyError.message && applyError.message.includes('Invalid version')) {
        const currentVersion = documentInstance.getVersion()
        if (version !== currentVersion) {
          return res.status(409).json({
            error: 'Version conflict',
            currentVersion: currentVersion,
            clientVersion: version,
          })
        }
        return res.status(400).json({ error: applyError.message })
      }
      throw applyError
    }

    if (result === null) {
      const currentVersion = documentInstance.getVersion()
      return res.status(409).json({
        error: 'Version conflict',
        currentVersion: currentVersion,
        clientVersion: version,
        message:
          version > currentVersion
            ? `Client is ahead of server (${version} > ${currentVersion}). Client needs to sync.`
            : `Client is behind server (${version} < ${currentVersion}). Client needs to catch up.`,
      })
    }

    try {
      await persistence.save(documentInstance)
    } catch (saveError: any) {
      console.error('Error saving to persistence:', saveError)
    }

    console.log(`Applied ${steps.length} steps, new version: ${result.version}`)

    res.json({
      version: result.version,
    })
  } catch (error: any) {
    console.error('Error adding events:', error)
    console.error('Error stack:', error.stack)

    if (error.message && error.message.includes('Invalid version')) {
      return res.status(400).json({ error: error.message })
    }

    res.status(500).json({
      error: 'Internal server error',
      message: error.message || 'Unknown error',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    })
  }
})

// Serve static files from client build in production (after API routes)
if (process.env.NODE_ENV === 'production') {
  // In Docker, __dirname is /app/server/dist, so we need to go up two levels
  // to /app, then into client/dist
  const clientDistPath = join(__dirname, '../../client/dist')
  app.use(express.static(clientDistPath))
  
  // Serve index.html for all non-API routes (SPA routing)
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(join(clientDistPath, 'index.html'))
    }
  })
}

initialize()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`\n🚀 Server running on http://localhost:${PORT}`)
      if (process.env.NODE_ENV === 'production') {
        console.log('📦 Serving client from production build')
      }
      console.log('✅ Ready to accept connections\n')
    })
  })
  .catch(error => {
    console.error('❌ Failed to initialize server:', error)
    process.exit(1)
  })
