import React, { useEffect, useState, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { sendableSteps, receiveTransaction, getVersion } from 'prosemirror-collab'
import { Step } from 'prosemirror-transform'
import { Node } from 'prosemirror-model'
import { EditorState, TextSelection } from 'prosemirror-state'
import { Collaboration } from '../extensions/Collaboration'
import { useCollaboration } from '../hooks/useCollaboration'
import WordCounter from './WordCounter'
import Toolbar from './Toolbar'
import './Editor.css'

type StepJSON = ReturnType<Step['toJSON']>

const REMOTE_CLIENT_ID = 'remote'

const parseSteps = (schema: any, steps: StepJSON[] | undefined): Step[] => {
  if (!steps || steps.length === 0) {
    return []
  }

  return steps.map(step => Step.fromJSON(schema, step))
}

const normalizeClientIDs = (
  clientIDs: string[] | undefined,
  length: number,
  fallback: string = REMOTE_CLIENT_ID
) => {
  if (clientIDs && clientIDs.length === length) {
    return clientIDs
  }

  return Array(length).fill(fallback)
}

const guardSelection = (transaction: any, baseSelection: any) => {
  if (
    !transaction.selection ||
    transaction.selection.$anchor.pos < 0 ||
    transaction.selection.$anchor.pos > transaction.doc.content.size
  ) {
    try {
      const mappedSelection = baseSelection?.map(transaction.doc, transaction.mapping)
      if (
        mappedSelection &&
        mappedSelection.$anchor.pos >= 0 &&
        mappedSelection.$anchor.pos <= transaction.doc.content.size
      ) {
        transaction.setSelection(mappedSelection)
      }
    } catch {
      // Preserve original selection behaviour if mapping fails.
    }
  }
}

const dispatchSteps = (
  editor: ReturnType<typeof useEditor>,
  steps: Step[],
  clientIDs: string[],
  options: { preserveSelection?: boolean; selectionSnapshot?: any } = {}
) => {
  if (!editor || steps.length === 0) {
    return null
  }

  const transaction = receiveTransaction(editor.state, steps, clientIDs)

  if (options.preserveSelection) {
    guardSelection(transaction, options.selectionSnapshot)
  }

  editor.view.dispatch(transaction)
  return transaction
}

const resetEditorStateFromDoc = (
  editor: ReturnType<typeof useEditor>,
  docJSON: any
) => {
  if (!editor || !docJSON) {
    return
  }

  const docNode = Node.fromJSON(editor.schema, docJSON)
  const newState = EditorState.create({
    doc: docNode,
    schema: editor.schema,
    plugins: editor.view.state.plugins,
  })

  editor.view.updateState(newState)

  // Keep collaboration plugin internals in sync.
  const syncTransaction = receiveTransaction(editor.state, [], [])
  editor.view.dispatch(syncTransaction)
}

const restoreSelectionFromSnapshot = (
  editor: ReturnType<typeof useEditor>,
  selectionSnapshot: any,
  previousDocSize: number
) => {
  if (!editor || !selectionSnapshot) {
    return
  }

  try {
    const oldPos = selectionSnapshot.anchor
    const newDocSize = editor.state.doc.content.size
    const relativePos = previousDocSize > 0 ? oldPos / previousDocSize : 0
    const newPos = Math.min(Math.floor(relativePos * newDocSize), newDocSize)
    const nextSelection = TextSelection.create(editor.state.doc, newPos)
    const trWithSelection = editor.state.tr.setSelection(nextSelection)
    editor.view.dispatch(trWithSelection)
  } catch {
    // Ignore selection restoration errors to avoid breaking editing.
  }
}

const reloadDocumentFromServer = async (
  editor: ReturnType<typeof useEditor>,
  catchUp: () => Promise<{ doc: any }>,
  selectionSnapshot: any
) => {
  if (!editor) {
    return
  }

  const previousDocSize = editor.state.doc.content.size
  const { doc: serverDoc } = await catchUp()

  if (serverDoc) {
    resetEditorStateFromDoc(editor, serverDoc)
    restoreSelectionFromSnapshot(editor, selectionSnapshot, previousDocSize)
  }
}

const Editor: React.FC = () => {
  const [wordCount, setWordCount] = useState(0)
  const [isInitialized, setIsInitialized] = useState(false)
  const [initialData, setInitialData] = useState<{ doc: any; version: number } | null>(null)
  const { sendSteps, receiveSteps, catchUp } = useCollaboration()
  const sendTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastSentVersionRef = useRef(0)
  const editorCreatedRef = useRef(false)
  const ourClientIDRef = useRef<string | null>(null)

  const handleVersionConflict = async (conflictError: any) => {
    if (!editor) {
      return
    }

    try {
      let serverVersion: number | null = null

      if (conflictError.response) {
        const errorData = await conflictError.response.json().catch(() => ({}))
        if (typeof errorData.currentVersion === 'number') {
          serverVersion = errorData.currentVersion
        }
      }

      const selectionSnapshot = editor.state.selection
      const fallbackVersion = getVersion(editor.state)
      const versionToUse = serverVersion ?? fallbackVersion
      const data = await receiveSteps(versionToUse)

      if (data && data.steps && data.steps.length > 0) {
        const parsedSteps = parseSteps(editor.schema, data.steps)
        const clientIDs = normalizeClientIDs(data.clientIDs, parsedSteps.length)

        dispatchSteps(editor, parsedSteps, clientIDs, {
          preserveSelection: true,
          selectionSnapshot,
        })

        if (serverVersion !== null && getVersion(editor.state) !== serverVersion) {
          await reloadDocumentFromServer(editor, catchUp, selectionSnapshot)
        }
      } else {
        await reloadDocumentFromServer(editor, catchUp, selectionSnapshot)
      }
    } catch (syncError: any) {
      console.error('Failed to sync after conflict:', syncError)
      try {
        await reloadDocumentFromServer(editor, catchUp, editor?.state.selection)
      } catch (catchUpError: any) {
        console.error('Failed to catch up:', catchUpError)
      }
    }
  }

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const data = await catchUp()
        setInitialData(data)
      } catch (error) {
        console.error('Failed to fetch initial data:', error)
        setInitialData({ doc: null, version: 0 })
      }
    }
    fetchInitialData()
  }, [catchUp])

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          history: false,
        }),
        Collaboration.configure({
          version: initialData?.version ?? 0,
        }),
      ],
      content: '<p>Loading...</p>',
      editorProps: {
        attributes: {
          class: 'prose prose-sm sm:prose lg:prose-lg xl:prose-2xl mx-auto focus:outline-none',
        },
      },
      onUpdate: ({ editor }) => {
        const text = editor.getText()
        const words = text
          .trim()
          .split(/\s+/)
          .filter(word => word.length > 0)
        setWordCount(words.length)
      },
      onCreate: () => {
        if (!editorCreatedRef.current) {
          editorCreatedRef.current = true
        }
      },
      editable: false,
      enableCoreExtensions: true,
    },
    [initialData]
  )

  useEffect(() => {
    if (!editor || !initialData || isInitialized) return

    const loadInitialDocument = async () => {
      if (initialData.doc) {
        resetEditorStateFromDoc(editor, initialData.doc)

        const currentVersion = getVersion(editor.state)

        if (currentVersion !== initialData.version) {
          try {
            const data = await receiveSteps(currentVersion)
            const parsedSteps = parseSteps(editor.schema, data?.steps)

            if (parsedSteps.length > 0) {
              const clientIDs = normalizeClientIDs(data?.clientIDs, parsedSteps.length)
              dispatchSteps(editor, parsedSteps, clientIDs)
            } else {
              const noopTransaction = receiveTransaction(editor.state, [], [])
              editor.view.dispatch(noopTransaction)
            }
          } catch (error: any) {
            console.error('Failed to sync version:', error)
          }
        }
      }

      editor.setEditable(true)
      setIsInitialized(true)
    }

    loadInitialDocument()
  }, [editor, initialData, isInitialized, receiveSteps])

  useEffect(() => {
    if (!editor || !isInitialized) return

    const handleUpdate = () => {
      const sendable = sendableSteps(editor.state)

      if (sendable && sendable.steps && sendable.steps.length > 0) {
        if (sendTimeoutRef.current) {
          clearTimeout(sendTimeoutRef.current)
        }

        sendTimeoutRef.current = setTimeout(async () => {
          try {
            const version = getVersion(editor.state)
            const stepsToSend = [...sendable.steps]
            const clientID = String(sendable.clientID)

            ourClientIDRef.current = clientID
            const result = await sendSteps(version, stepsToSend, clientID)

            dispatchSteps(
              editor,
              stepsToSend,
              Array(stepsToSend.length).fill(clientID)
            )

            if (result.version !== version + stepsToSend.length) {
              const currentVersion = getVersion(editor.state)
              const data = await receiveSteps(currentVersion)
              const parsedSteps = parseSteps(editor.schema, data?.steps)

              if (parsedSteps.length > 0) {
                const clientIDs = normalizeClientIDs(data?.clientIDs, parsedSteps.length)
                dispatchSteps(editor, parsedSteps, clientIDs)
              }
            }

            lastSentVersionRef.current = result.version
          } catch (error: any) {
            if (error.message === 'Version conflict' || error.response?.status === 409) {
              await handleVersionConflict(error)
            } else {
              console.error('Failed to send steps:', error)
            }
          }
        }, 200)
      }
    }

    editor.on('update', handleUpdate)

    return () => {
      if (sendTimeoutRef.current) {
        clearTimeout(sendTimeoutRef.current)
      }
      editor.off('update', handleUpdate)
    }
  }, [editor, isInitialized, sendSteps, receiveSteps])

  useEffect(() => {
    if (!editor || !isInitialized) return

    const poll = async () => {
      try {
        const version = getVersion(editor.state)
        const data = await receiveSteps(version)

        if (data && data.steps && Array.isArray(data.steps) && data.steps.length > 0) {
          const parsedSteps = parseSteps(editor.schema, data.steps)
          const clientIDs = normalizeClientIDs(data.clientIDs, parsedSteps.length)
          const ourClientID = ourClientIDRef.current
          const allStepsAreOurs =
            ourClientID && clientIDs.every(id => String(id) === String(ourClientID))

          if (allStepsAreOurs) {
            const tr = receiveTransaction(editor.state, parsedSteps, clientIDs)
            if (!tr.docChanged) {
              editor.view.dispatch(tr)
            }
          } else {
            dispatchSteps(editor, parsedSteps, clientIDs, {
              preserveSelection: true,
              selectionSnapshot: editor.state.selection,
            })
          }
        }
      } catch (error: any) {
        if (
          error.message === 'History no longer available' ||
          error.message === 'Invalid version'
        ) {
          const { doc } = await catchUp()
          if (doc) {
            editor.commands.setContent(doc)
          }
        } else if (!error.message?.includes('no new steps')) {
          console.error('Failed to receive steps:', error)
        }
      }
    }

    pollIntervalRef.current = setInterval(poll, 500)

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current)
      }
    }
  }, [editor, isInitialized, receiveSteps, catchUp])

  useEffect(() => {
    if (!editor) return

    const updateWordCount = () => {
      const text = editor.getText()
      const words = text
        .trim()
        .split(/\s+/)
        .filter(word => word.length > 0)
      setWordCount(words.length)
    }

    editor.on('update', updateWordCount)
    updateWordCount()

    return () => {
      editor.off('update', updateWordCount)
    }
  }, [editor])

  if (!initialData || !editor) {
    return <div className="editor-loading">Loading editor...</div>
  }

  return (
    <div className="editor-container">
      <div className="editor-toolbar-wrapper">
        <Toolbar editor={editor} />
        <WordCounter count={wordCount} />
      </div>
      <div className="editor-content">
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

export default Editor
