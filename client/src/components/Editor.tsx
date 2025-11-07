import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Step } from 'prosemirror-transform'
import { sendableSteps, receiveTransaction, getVersion } from 'prosemirror-collab'
import { Collaboration } from '../extensions/Collaboration'
import { useCollaboration } from '../hooks/useCollaboration'
import Toolbar from './Toolbar'
import WordCounter from './WordCounter'
import './Editor.css'

const Editor = () => {
  const [initialData, setInitialData] = useState<{ doc: any; version: number } | null>(null)
  const [isReady, setIsReady] = useState(false)
  const [wordCount, setWordCount] = useState(0)
  const { catchUp, sendSteps, receiveSteps } = useCollaboration()
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    catchUp()
      .then(setInitialData)
      .catch(error => {
        console.error(error)
        setInitialData({ doc: null, version: 0 })
      })
  }, [catchUp])

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({ history: false }),
        Collaboration.configure({ version: initialData?.version ?? 0 }),
      ],
      content: initialData?.doc ?? '<p>Loading latest document…</p>',
      editable: Boolean(initialData),
    },
    [initialData?.version]
  )

  useEffect(() => {
    if (!editor || !initialData || isReady) {
      return
    }

    if (initialData.doc) {
      editor.commands.setContent(initialData.doc)
    }
    setIsReady(true)
  }, [editor, initialData, isReady])

  useEffect(() => {
    if (!editor || !isReady) return

    const handleUpdate = async () => {
      const payload = sendableSteps(editor.state)
      if (!payload) return

      const jsonSteps = payload.steps.map(step => step.toJSON())
      await sendSteps(getVersion(editor.state), jsonSteps, String(payload.clientID))
    }

    editor.on('update', handleUpdate)
    return () => editor.off('update', handleUpdate)
  }, [editor, isReady, sendSteps])

  useEffect(() => {
    if (!editor || !isReady) return

    pollingRef.current = setInterval(async () => {
      const version = getVersion(editor.state)
      const updates = await receiveSteps(version)
      if (!updates?.steps?.length) {
        return
      }

      const steps = updates.steps.map((step: any) => Step.fromJSON(editor.schema, step))
      const transaction = receiveTransaction(editor.state, steps, updates.clientIDs)
      editor.view.dispatch(transaction)
    }, 1000)

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current)
      }
    }
  }, [editor, isReady, receiveSteps])

  useEffect(() => {
    if (!editor) {
      return
    }

    const updateCount = () => {
      const text = editor.getText()
      const count = text
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
      setWordCount(count)
    }

    editor.on('update', updateCount)
    updateCount()

    return () => {
      editor.off('update', updateCount)
    }
  }, [editor])

  return (
    <div className="editor">
      <Toolbar editor={editor} />
      <WordCounter count={wordCount} />
      {!isReady || !editor ? <p>Connecting to document service…</p> : <EditorContent editor={editor} />}
    </div>
  )
}

export default Editor
