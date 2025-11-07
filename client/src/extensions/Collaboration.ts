import { Extension } from '@tiptap/core'
import { collab } from 'prosemirror-collab'

export interface CollaborationOptions {
  version: number
}

export const Collaboration = Extension.create<CollaborationOptions>({
  name: 'collaboration',

  addOptions() {
    return {
      version: 0,
    }
  },

  addProseMirrorPlugins() {
    return [
      collab({
        version: this.options.version,
      }),
    ]
  },
})
