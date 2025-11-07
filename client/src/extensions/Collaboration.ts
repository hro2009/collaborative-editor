import { Extension } from '@tiptap/core'
import { collab } from 'prosemirror-collab'

export const Collaboration = Extension.create<{ version: number }>({
  name: 'collaboration',
  addOptions() {
    return { version: 0 }
  },
  addProseMirrorPlugins() {
    return [
      collab({
        version: this.options.version,
        clientID: Math.floor(Math.random() * 1_000_000),
      }),
    ]
  },
})
