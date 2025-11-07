import React, { useEffect, useState, useRef } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { sendableSteps, receiveTransaction, getVersion } from 'prosemirror-collab'
import { Step } from 'prosemirror-transform'
import { Node } from 'prosemirror-model'
import { EditorState } from 'prosemirror-state'
import { Collaboration } from '../extensions/Collaboration'
import { useCollaboration } from '../hooks/useCollaboration'
import WordCounter from './WordCounter'
import Toolbar from './Toolbar'
import './Editor.css'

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
        const { state } = editor.view
        const doc = Node.fromJSON(editor.schema, initialData.doc)
        const newState = EditorState.create({
          doc: doc,
          schema: editor.schema,
          plugins: state.plugins,
        })
        editor.view.updateState(newState)

        const { receiveTransaction, getVersion } = await import('prosemirror-collab')
        const currentVersion = getVersion(editor.state)

        if (currentVersion !== initialData.version) {
          try {
            const data = await receiveSteps(currentVersion)
            if (data && data.steps && data.steps.length > 0) {
              const parsedSteps = data.steps.map((s: any) => Step.fromJSON(editor.schema, s))
              const clientIDs = data.clientIDs || Array(parsedSteps.length).fill('remote')
              const syncTr = receiveTransaction(editor.state, parsedSteps, clientIDs)
              editor.view.dispatch(syncTr)
            } else {
              const syncTr = receiveTransaction(editor.state, [], [])
              editor.view.dispatch(syncTr)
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

            const confirmTr = receiveTransaction(
              editor.state,
              stepsToSend,
              Array(stepsToSend.length).fill(clientID)
            )
            editor.view.dispatch(confirmTr)

            if (result.version !== version + stepsToSend.length) {
              const currentVersion = getVersion(editor.state)
              const data = await receiveSteps(currentVersion)
              if (data && data.steps && data.steps.length > 0) {
                const parsedSteps = data.steps.map((s: any) => Step.fromJSON(editor.schema, s))
                const tr = receiveTransaction(
                  editor.state,
                  parsedSteps,
                  data.clientIDs || Array(parsedSteps.length).fill('remote')
                )
                editor.view.dispatch(tr)
              }
            }

            lastSentVersionRef.current = result.version
          } catch (error: any) {
            if (error.message === 'Version conflict' || error.response?.status === 409) {
              try {
                let serverVersion = null
                if (error.response) {
                  const errorData = await error.response.json().catch(() => ({}))
                  serverVersion = errorData.currentVersion
                }

                const currentVersion = getVersion(editor.state)
                const versionToUse =
                  serverVersion !== null && serverVersion !== undefined
                    ? serverVersion
                    : currentVersion
                const data = await receiveSteps(versionToUse)

                if (data && data.steps && data.steps.length > 0) {
                  const currentSelection = editor.state.selection
                  const parsedSteps = data.steps.map((s: any) => Step.fromJSON(editor.schema, s))
                  const tr = receiveTransaction(
                    editor.state,
                    parsedSteps,
                    data.clientIDs || Array(parsedSteps.length).fill('remote')
                  )

                  if (
                    !tr.selection ||
                    tr.selection.$anchor.pos < 0 ||
                    tr.selection.$anchor.pos > tr.doc.content.size
                  ) {
                    try {
                      const mappedSelection = currentSelection.map(tr.doc, tr.mapping)
                      if (mappedSelection) {
                        tr.setSelection(mappedSelection)
                      }
                    } catch (e) {
                      // Selection mapping failed
                    }
                  }

                  editor.view.dispatch(tr)
                  const syncedVersion = getVersion(editor.state)

                  if (syncedVersion !== serverVersion) {
                    const { doc: serverDoc } = await catchUp()
                    if (serverDoc) {
                      const currentSelection = editor.state.selection
                      const { Node } = await import('prosemirror-model')
                      const { EditorState } = await import('prosemirror-state')
                      const docNode = Node.fromJSON(editor.schema, serverDoc)
                      const newState = EditorState.create({
                        doc: docNode,
                        schema: editor.schema,
                        plugins: editor.view.state.plugins,
                      })
                      const { receiveTransaction: receiveTransactionSync } = await import(
                        'prosemirror-collab'
                      )
                      const syncTr = receiveTransactionSync(newState, [], [])
                      editor.view.dispatch(syncTr)
                      const updatedState = editor.state
                      try {
                        const oldPos = currentSelection.anchor
                        const oldDocSize = editor.state.doc.content.size
                        const newDocSize = newState.doc.content.size
                        const relativePos = oldDocSize > 0 ? oldPos / oldDocSize : 0
                        const newPos = Math.min(Math.floor(relativePos * newDocSize), newDocSize)
                        const { TextSelection } = await import('prosemirror-state')
                        const newSelection = TextSelection.create(updatedState.doc, newPos)
                        const trWithSelection = updatedState.tr.setSelection(newSelection)
                        editor.view.dispatch(trWithSelection)
                      } catch (e) {
                        // Selection preservation failed
                      }
                    }
                  }
                } else {
                  const { doc: serverDoc } = await catchUp()
                  if (serverDoc) {
                    const currentSelection = editor.state.selection
                    const { Node } = await import('prosemirror-model')
                    const { EditorState } = await import('prosemirror-state')
                    const docNode = Node.fromJSON(editor.schema, serverDoc)
                    const newState = EditorState.create({
                      doc: docNode,
                      schema: editor.schema,
                      plugins: editor.view.state.plugins,
                    })
                    const { receiveTransaction: receiveTransactionSync } = await import(
                      'prosemirror-collab'
                    )
                    const syncTr = receiveTransactionSync(newState, [], [])
                    editor.view.dispatch(syncTr)
                    const updatedState = editor.state
                    try {
                      const oldPos = currentSelection.anchor
                      const oldDocSize = editor.state.doc.content.size
                      const newDocSize = newState.doc.content.size
                      const relativePos = oldDocSize > 0 ? oldPos / oldDocSize : 0
                      const newPos = Math.min(Math.floor(relativePos * newDocSize), newDocSize)
                      const { TextSelection } = await import('prosemirror-state')
                      const newSelection = TextSelection.create(updatedState.doc, newPos)
                      const trWithSelection = updatedState.tr.setSelection(newSelection)
                      editor.view.dispatch(trWithSelection)
                    } catch (e) {
                      // Selection preservation failed
                    }
                  }
                }
              } catch (syncError: any) {
                console.error('Failed to sync after conflict:', syncError)
                try {
                  const { doc } = await catchUp()
                  if (doc) {
                    const currentSelection = editor.state.selection
                    const { Node } = await import('prosemirror-model')
                    const { EditorState } = await import('prosemirror-state')
                    const docNode = Node.fromJSON(editor.schema, doc)
                    const newState = EditorState.create({
                      doc: docNode,
                      schema: editor.schema,
                      plugins: editor.view.state.plugins,
                    })
                    const { receiveTransaction: receiveTransactionSync } = await import(
                      'prosemirror-collab'
                    )
                    const syncTr = receiveTransactionSync(newState, [], [])
                    editor.view.dispatch(syncTr)
                    const updatedState = editor.state
                    try {
                      const oldPos = currentSelection.anchor
                      const oldDocSize = editor.state.doc.content.size
                      const newDocSize = newState.doc.content.size
                      const relativePos = oldDocSize > 0 ? oldPos / oldDocSize : 0
                      const newPos = Math.min(Math.floor(relativePos * newDocSize), newDocSize)
                      const { TextSelection } = await import('prosemirror-state')
                      const newSelection = TextSelection.create(updatedState.doc, newPos)
                      const trWithSelection = updatedState.tr.setSelection(newSelection)
                      editor.view.dispatch(trWithSelection)
                    } catch (e) {
                      // Selection preservation failed
                    }
                  }
                } catch (catchUpError: any) {
                  console.error('Failed to catch up:', catchUpError)
                }
              }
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
          const currentSelection = editor.state.selection
          const parsedSteps = data.steps.map((s: any) => Step.fromJSON(editor.schema, s))
          const clientIDs = data.clientIDs || Array(parsedSteps.length).fill('remote')
          const ourClientID = ourClientIDRef.current
          const allStepsAreOurs =
            ourClientID && clientIDs.every(id => String(id) === String(ourClientID))

          if (allStepsAreOurs) {
            const tr = receiveTransaction(editor.state, parsedSteps, clientIDs)
            if (!tr.docChanged) {
              editor.view.dispatch(tr)
            }
          } else {
            const tr = receiveTransaction(editor.state, parsedSteps, clientIDs)

            if (
              !tr.selection ||
              tr.selection.$anchor.pos < 0 ||
              tr.selection.$anchor.pos > tr.doc.content.size
            ) {
              try {
                const mappedSelection = currentSelection.map(tr.doc, tr.mapping)
                if (
                  mappedSelection &&
                  mappedSelection.$anchor.pos >= 0 &&
                  mappedSelection.$anchor.pos <= tr.doc.content.size
                ) {
                  tr.setSelection(mappedSelection)
                }
              } catch (e) {
                // Selection mapping failed
              }
            }

            editor.view.dispatch(tr)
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
