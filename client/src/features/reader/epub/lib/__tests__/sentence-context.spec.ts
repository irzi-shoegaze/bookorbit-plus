import { afterEach, describe, expect, it } from 'vitest'
import { getSentenceContext } from '../sentence-context'

function selectText(html: string, text: string): Range {
  document.body.innerHTML = html
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const at = node.data.indexOf(text)
    if (at < 0) continue
    const range = document.createRange()
    range.setStart(node, at)
    range.setEnd(node, at + text.length)
    return range
  }
  throw new Error(`"${text}" not found`)
}

describe('getSentenceContext', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('returns only the sentence around the word, across inline markup and line breaks', () => {
    const range = selectText('<p>It was dark. The <em>lantern</em>\n   flickered twice. Nobody spoke.</p>', 'lantern')
    expect(getSentenceContext(range, 'en')).toBe('The lantern flickered twice.')
  })

  it('uses the selected occurrence when the word repeats', () => {
    const range = selectText('<p>The sea was calm. The <b>sea</b> birds circled above.</p>', 'sea')
    range.selectNodeContents(document.querySelector('b')!)
    expect(getSentenceContext(range, 'en')).toBe('The sea birds circled above.')
  })

  it('ignores the space a double click selects with the word', () => {
    const range = selectText('<p>It was dark. Rain fell.</p>', ' Rain ')
    expect(getSentenceContext(range, 'en')).toBe('Rain fell.')
  })

  it('returns null for a phrase, a word that stands alone, and no selection', () => {
    expect(getSentenceContext(selectText('<p>The lantern flickered.</p>', 'The lantern'), 'en')).toBeNull()
    expect(getSentenceContext(selectText('<h1>Prologue.</h1>', 'Prologue'), 'en')).toBeNull()
    expect(getSentenceContext(null, 'en')).toBeNull()
  })

  it('still works when the book carries an invalid language tag', () => {
    const range = selectText('<p>The lantern flickered.</p>', 'lantern')
    expect(getSentenceContext(range, 'not a language')).toBe('The lantern flickered.')
  })
})
