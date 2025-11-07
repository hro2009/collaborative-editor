import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useCollaboration } from './useCollaboration'

declare global {
  var fetch: typeof globalThis.fetch
}

global.fetch = vi.fn() as any

describe('useCollaboration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('catchUp', () => {
    it('should fetch document state from server', async () => {
      const mockDoc = {
        type: 'doc',
        content: [{ type: 'paragraph', content: [] }],
      }
      const mockResponse = {
        doc: mockDoc,
        version: 5,
      }

      ;(global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      })

      const { result } = renderHook(() => useCollaboration())

      const data = await result.current.catchUp()

      expect(data.doc).toEqual(mockDoc)
      expect(data.version).toBe(5)
      expect(global.fetch).toHaveBeenCalledWith('/api/doc')
    })

    it('should throw error on failed fetch', async () => {
      ;(global.fetch as any).mockResolvedValueOnce({
        ok: false,
        statusText: 'Not Found',
      })

      const { result } = renderHook(() => useCollaboration())

      await expect(result.current.catchUp()).rejects.toThrow('Failed to fetch document')
    })
  })

  describe('sendSteps', () => {
    it('should send steps to server', async () => {
      const mockStep = {
        stepType: 'replace',
        from: 0,
        to: 0,
        toJSON: () => ({ stepType: 'replace', from: 0, to: 0 }),
      }
      const mockSteps = [mockStep]
      const mockResponse = { version: 1 }

      ;(global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      })

      const { result } = renderHook(() => useCollaboration())

      const response = await result.current.sendSteps(0, mockSteps as any, 'client-1')

      expect(response.version).toBe(1)
      expect(global.fetch).toHaveBeenCalledWith('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: expect.any(String),
      })
    })

    it('should throw error on version conflict', async () => {
      const mockStep = {
        stepType: 'replace',
        from: 0,
        to: 0,
        toJSON: () => ({ stepType: 'replace', from: 0, to: 0 }),
      }
      const mockSteps = [mockStep]

      ;(global.fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 409,
      })

      const { result } = renderHook(() => useCollaboration())

      await expect(result.current.sendSteps(0, mockSteps as any, 'client-1')).rejects.toThrow(
        'Version conflict'
      )
    })
  })

  describe('receiveSteps', () => {
    it('should receive steps from server', async () => {
      const mockResponse = {
        steps: [{ stepType: 'replace', from: 0, to: 0 }],
        clientIDs: ['client-1'],
      }

      ;(global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      })

      const { result } = renderHook(() => useCollaboration())

      const data = await result.current.receiveSteps(0)

      expect(data).not.toBeNull()
      expect(data?.steps).toEqual(mockResponse.steps)
      expect(data?.clientIDs).toEqual(['client-1'])
      expect(global.fetch).toHaveBeenCalledWith('/api/events?version=0')
    })

    it('should return empty arrays when no steps available', async () => {
      ;(global.fetch as any).mockResolvedValueOnce({
        ok: true,
        json: async () => ({ steps: [], clientIDs: [] }),
      })

      const { result } = renderHook(() => useCollaboration())

      const data = await result.current.receiveSteps(0)

      expect(data).not.toBeNull()
      expect(data?.steps).toEqual([])
      expect(data?.clientIDs).toEqual([])
    })

    it('should throw error on history unavailable', async () => {
      ;(global.fetch as any).mockResolvedValueOnce({
        ok: false,
        status: 410,
      })

      const { result } = renderHook(() => useCollaboration())

      await expect(result.current.receiveSteps(0)).rejects.toThrow(
        'History no longer available'
      )
    })
  })
})

