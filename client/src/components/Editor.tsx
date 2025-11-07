import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Step } from 'prosemirror-transform'
import { sendableSteps, receiveTransaction, getVersion } from 'prosemirror-collab'
import { Collaboration } from '../extensions/Collaboration'
import { useCollaboration } from '../hooks/useCollaboration'
import './Editor.css'

const Editor = () => {
  const [isLoaded, setIsLoaded] = useState(false)
  const { catchUp, sendSteps, receiveSteps } = useCollaboration()
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ history: false }),
      Collaboration,
    ],
    content: '<p>Connecting to collaboration service…</p>',
  })

  useEffect(() => {
    if (!editor || isLoaded) return

    catchUp()
      .then(({ doc, version }) => {
        if (doc) {
          editor.commands.setContent(doc)
        }
        editor.chain().focus().run()
        editor.view.dispatch(receiveTransaction(editor.state, [], []))
        editor?.chain().setMeta('collabVersion', version)
        setIsLoaded(true)
      })
      .catch(error => {
        console.error(error)
        setIsLoaded(true)
      })
  }, [editor, isLoaded, catchUp])

  useEffect(() => {
    if (!editor || !isLoaded) return

    const handleUpdate = async () => {
      const sendable = sendableSteps(editor.state)
      if (!sendable) {
        return
      }

      const version = getVersion(editor.state)
      const payload = sendable.steps.map(step => step.toJSON())
      await sendSteps(version, payload, String(sendable.clientID))
    }

    editor.on('update', handleUpdate)

    return () => {
      editor.off('update', handleUpdate)
    }
  }, [editor, isLoaded, sendSteps])

  useEffect(() => {
    if (!editor || !isLoaded) return

    pollingRef.current = setInterval(async () => {
      const version = getVersion(editor.state)
      const { steps, clientIDs } = await receiveSteps(version)
      if (steps?.length) {
        const mapped = steps.map((step: any) => Step.fromJSON(editor.schema, step))
        const transaction = receiveTransaction(editor.state, mapped, clientIDs)
        editor.view.dispatch(transaction)
      }
    }, 750)

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current)
      }
    }
  }, [editor, isLoaded, receiveSteps])

  return (
    <div className="editor">
      {!isLoaded ? <p>Syncing latest document…</p> : <EditorContent editor={editor} />}
    </div>
  )
}

export default Editor
