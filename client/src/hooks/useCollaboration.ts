import { useCallback } from 'react'

const API_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000'

export type CollaborationState = {
  doc: any
  version: number
}

export const useCollaboration = () => {
  const catchUp = useCallback(async () => {
    const response = await fetch(`${API_URL}/document`)
    if (!response.ok) {
      throw new Error('Failed to load document')
    }
    return (await response.json()) as CollaborationState
  }, [])

  const sendSteps = useCallback(async (version: number, steps: any[], clientID: string) => {
    const response = await fetch(`${API_URL}/steps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, steps, clientID }),
    })

    if (!response.ok) {
      throw new Error('Failed to send steps')
    }

    return await response.json()
  }, [])

  const receiveSteps = useCallback(async (version: number) => {
    const response = await fetch(`${API_URL}/steps?version=${version}`)
    if (!response.ok) {
      throw new Error('Failed to receive steps')
    }
    return await response.json()
  }, [])

  return { catchUp, sendSteps, receiveSteps }
}
