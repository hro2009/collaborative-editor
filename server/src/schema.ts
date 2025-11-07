import { Schema } from 'prosemirror-model'

export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      content: 'inline*',
      group: 'block',
      parseDOM: [{ tag: 'p' }],
      toDOM() {
        return ['p', 0]
      },
    },
    text: {
      group: 'inline',
    },
  },
  marks: {
    bold: {
      parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: () => null }],
      toDOM() {
        return ['strong', 0]
      },
    },
    italic: {
      parseDOM: [{ tag: 'em' }, { tag: 'i', getAttrs: () => null }],
      toDOM() {
        return ['em', 0]
      },
    },
  },
})
