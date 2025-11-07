import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import './Editor.css'

const Editor = () => {
  const editor = useEditor({
    extensions: [StarterKit],
    content: '<p>Welcome to the collaborative editor project!</p>',
  })

  return (
    <div className="editor">
      <EditorContent editor={editor} />
    </div>
  )
}

export default Editor
