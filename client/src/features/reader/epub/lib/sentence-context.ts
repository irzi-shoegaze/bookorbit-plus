import { TRANSLATION_CHAR_LIMIT } from '../services/translation.types'

const BLOCK_SELECTOR = 'p, li, blockquote, dd, dt, td, th, h1, h2, h3, h4, h5, h6, figcaption, div'

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** The sentence a single selected word sits in, or null when the selection is longer or stands alone. */
export function getSentenceContext(range: Range | null, language?: string): string | null {
  if (!range || typeof Intl.Segmenter === 'undefined') return null

  const selected = range.toString()
  const word = selected.trim()
  if (!word || /\s/.test(word)) return null

  // The range lives in the book's iframe, so `instanceof Element` would compare against the wrong realm.
  const start = range.startContainer
  const element = start.nodeType === Node.ELEMENT_NODE ? (start as Element) : start.parentElement
  const block = element?.closest(BLOCK_SELECTOR)
  if (!block) return null

  const leading = block.ownerDocument.createRange()
  leading.selectNodeContents(block)
  leading.setEnd(range.startContainer, range.startOffset)
  const offset = leading.toString().length + (selected.length - selected.trimStart().length)

  // Line breaks in the markup are only spacing, but the segmenter ends a sentence at each one.
  const text = (block.textContent ?? '').replace(/\s/g, ' ')
  const segment = createSegmenter(language).segment(text).containing(offset)
  const sentence = collapseWhitespace(segment?.segment ?? '')
  if (!sentence.includes(word) || sentence.length > TRANSLATION_CHAR_LIMIT) return null

  const hasOtherWords = /[\p{L}\p{N}]/u.test(sentence.replace(word, ''))
  return hasOtherWords ? sentence : null
}

function createSegmenter(language?: string): Intl.Segmenter {
  try {
    return new Intl.Segmenter(language || undefined, { granularity: 'sentence' })
  } catch {
    // Book metadata can carry a language that is not a valid tag.
    return new Intl.Segmenter(undefined, { granularity: 'sentence' })
  }
}
