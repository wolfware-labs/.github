import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SVG_NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/
// SVG whitespace is space, tab, CR and LF only; JavaScript's \s and trim()
// also take Unicode spaces such as U+00A0 and U+FEFF.
const SVG_TRIM = /^[ \t\r\n]+|[ \t\r\n]+$/g
const SVG_SEPARATOR = /[ \t\r\n]*,[ \t\r\n]*|[ \t\r\n]+/
// XML attributes: name, optional whitespace around =, a value in either quote
// style. The <svg> tag is matched attribute by attribute, so a > inside a
// quoted value does not end it.
const ATTRIBUTE = /([^ \t\r\n=/>]+)[ \t\r\n]*=[ \t\r\n]*(?:"([^"]*)"|'([^']*)')/g
// Comments, CDATA sections, processing instructions and the DOCTYPE can hold
// <svg ...> and </svg> text; they are blanked out, same length, before the
// tags are looked for, so offsets into the source stay valid. An unclosed one
// runs to the end of the file, as XML reads it, and is matched once rather
// than rescanned from every later start. A DOCTYPE is read only in its plain
// form, quoted literals included; one that opens an internal subset ends at
// its [, which the group captures, and is refused, since a subset's own
// comments and literals can hold ] and > and logo exports never carry one.
const NOT_MARKUP =
  /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<!DOCTYPE(?:[^[>"']|"[^"]*(?:"|$)|'[^']*(?:'|$))*(?:>|(\[)|$)/g
// An end tag may have whitespace before its >, as XML allows. Attribute values
// are not skipped: a well-formed file cannot hold a raw < in one (XML 1.0
// section 3.1, AttValue), and the reader expects well-formed logo exports.
const SVG_CLOSE = /<\/svg[ \t\r\n]*>/g
const SVG_OPEN = new RegExp(
  `<svg((?:[ \\t\\r\\n]+${ATTRIBUTE.source})*)[ \\t\\r\\n]*(?<selfClosing>/?)>`,
)

// Reads a logo SVG from the landing checkout and returns its own viewBox, the
// width and height that viewBox gives, and the markup inside its <svg>
// element, so the banner can nest it at any size in its own coordinates.
export function readLogo(root, file) {
  const source = readFileSync(join(root, file), 'utf8')
  const markup = source.replace(NOT_MARKUP, (text, subset) => {
    if (subset) {
      throw new Error(`${file}: internal DOCTYPE subset not supported`)
    }
    return ' '.repeat(text.length)
  })
  const open = markup.match(SVG_OPEN)
  const attribute = [...(open?.[1].matchAll(ATTRIBUTE) ?? [])].find(
    ([, name]) => name === 'viewBox',
  )
  const viewBox = attribute?.[2] ?? attribute?.[3]
  if (!viewBox) throw new Error(`${file}: no viewBox on the <svg> element`)
  // SVG's grammar: four numbers separated by whitespace or one comma. Each
  // token is matched before Number(), which also takes hex, binary and ''.
  const tokens = viewBox.replace(SVG_TRIM, '').split(SVG_SEPARATOR)
  const numbers = tokens.map(Number)
  const [width, height] = numbers.slice(2)
  if (
    tokens.length !== 4 ||
    !tokens.every((token) => SVG_NUMBER.test(token)) ||
    !numbers.every(Number.isFinite) ||
    !(width > 0) ||
    !(height > 0)
  ) {
    throw new Error(
      `${file}: viewBox "${viewBox}" is not four finite numbers with a positive size`,
    )
  }
  // A self-closing <svg/>, or one holding only blanks and comments (already
  // blanked in markup), has no artwork and would leave a hole in the banner.
  const empty = new Error(`${file}: the <svg> element is empty`)
  if (open.groups.selfClosing) throw empty
  // The root ends at the last </svg> in markup, where comments and processing
  // instructions after it, and any </svg> text inside them, are blanked. In a
  // well-formed file the root's end tag is the last one, so nesting is not
  // counted; a root that is never closed is not well-formed (XML 1.0 section
  // 2.1) and is out of scope, like a raw < in an attribute value.
  const start = open.index + open[0].length
  const end = [...markup.matchAll(SVG_CLOSE)].at(-1)?.index ?? -1
  if (end < start) throw new Error(`${file}: no </svg> closing the <svg> element`)
  if (!markup.slice(start, end).trim()) throw empty
  const inner = source.slice(start, end)
  return { viewBox, width, height, inner }
}
