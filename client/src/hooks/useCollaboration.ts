import { useCallback } from 'react'

const API_BASE_URL = '/api'

interface DocumentData {
  doc: any
  version: number
}

export const useCollaboration = () => {
  const catchUp = useCallback(async (): Promise<DocumentData> => {
    const response = await fetch(`${API_BASE_URL}/doc`)
    if (!response.ok) {
      throw new Error(`Failed to fetch document: ${response.statusText}`)
    }
    const data = await response.json()
    return {
      doc: data.doc,
      version: data.version || 0,
    }
  }, [])

  const sendSteps = useCallback(
    async (version: number, steps: any[], clientID: string): Promise<{ version: number }> => {
      const response = await fetch(`${API_BASE_URL}/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          version,
          steps: steps.map(step => step.toJSON()),
          clientID,
        }),
      })

      if (response.status === 409) {
        const error: any = new Error('Version conflict')
        error.response = response
        throw error
      }

      if (response.status === 400) {
        throw new Error('Invalid version')
      }

      if (!response.ok) {
        throw new Error(`Failed to send steps: ${response.statusText}`)
      }

      const data = await response.json()
      return { version: data.version }
    },
    []
  )

  const receiveSteps = useCallback(
    async (version: number): Promise<{ steps: any[]; clientIDs: string[] } | null> => {
      const response = await fetch(`${API_BASE_URL}/events?version=${version}`)

      if (response.status === 410) {
        throw new Error('History no longer available')
      }

      if (response.status === 400) {
        throw new Error('Invalid version')
      }

      if (!response.ok) {
        throw new Error(`Failed to receive steps: ${response.statusText}`)
      }

      const data = await response.json()

      return {
        steps: data.steps || [],
        clientIDs: data.clientIDs || [],
      }
    },
    []
  )

  return {
    catchUp,
    sendSteps,
    receiveSteps,
  }
}
