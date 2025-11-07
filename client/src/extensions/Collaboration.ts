import { Extension } from '@tiptap/core'
import { collab } from 'prosemirror-collab'

export const Collaboration = Extension.create({
  name: 'collaboration',
  addProseMirrorPlugins() {
    return [collab({ clientID: Math.floor(Math.random() * 1_000_000) })]
  },
})
