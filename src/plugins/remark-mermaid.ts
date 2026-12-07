type MdastNode = {
  type: string
  lang?: string | null
  value?: string
  children?: MdastNode[]
  data?: {
    hName?: string
    hProperties?: Record<string, unknown>
  }
}

function transformCodeBlock(node: MdastNode) {
  if (node.type !== 'code' || node.lang?.trim().toLowerCase() !== 'mermaid')
    return

  const source = node.value ?? ''
  node.type = 'blockquote'
  delete node.lang
  delete node.value
  node.data = {
    hName: 'div',
    hProperties: {
      className: ['mermaid-frame'],
      'data-pagefind-ignore': 'all'
    }
  }
  node.children = [
    {
      type: 'paragraph',
      data: {
        hName: 'pre',
        hProperties: {
          className: ['mermaid']
        }
      },
      children: [{ type: 'text', value: source }]
    }
  ]
}

function walk(node: MdastNode) {
  transformCodeBlock(node)
  node.children?.forEach(walk)
}

export default function remarkMermaid() {
  return (tree: unknown) => walk(tree as MdastNode)
}
