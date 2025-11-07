import { Editor as EditorType } from '@tiptap/react'
import './Toolbar.css'

type Props = {
  editor: EditorType | null
}

const Toolbar = ({ editor }: Props) => {
  if (!editor) {
    return null
  }

  const toggle = (command: () => EditorType) => () => {
    command().run()
  }

  return (
    <div className="toolbar">
      <button
        type="button"
        className={editor.isActive('bold') ? 'active' : ''}
        onClick={toggle(() => editor.chain().focus().toggleBold())}
      >
        Bold
      </button>
      <button
        type="button"
        className={editor.isActive('italic') ? 'active' : ''}
        onClick={toggle(() => editor.chain().focus().toggleItalic())}
      >
        Italic
      </button>
      <button type="button" onClick={toggle(() => editor.chain().focus().setParagraph())}>
        Paragraph
      </button>
    </div>
  )
}

export default Toolbar
