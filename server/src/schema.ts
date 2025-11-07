import { Schema, MarkSpec } from 'prosemirror-model'
import { schema as baseSchema } from 'prosemirror-schema-basic'
import { addListNodes } from 'prosemirror-schema-list'

const marks: { [key: string]: MarkSpec } = {}

baseSchema.spec.marks.forEach((key: string, markSpec: MarkSpec) => {
  if (key !== 'strong' && key !== 'em') {
    marks[key] = markSpec
  }
})

marks.bold = {
  parseDOM: [
    { tag: 'strong' },
    { tag: 'b', getAttrs: () => ({}) },
    {
      style: 'font-weight',
      getAttrs: value => /^(bold(er)?|[5-9]\d{2,})$/.test(value as string) && {},
    },
  ],
  toDOM() {
    return ['strong', 0]
  },
}

marks.italic = {
  parseDOM: [{ tag: 'em' }, { tag: 'i', getAttrs: () => ({}) }, { style: 'font-style=italic' }],
  toDOM() {
    return ['em', 0]
  },
}

export const schema = new Schema({
  nodes: addListNodes(baseSchema.spec.nodes, 'paragraph block*', 'block'),
  marks,
})
