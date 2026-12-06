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
const SVG_OPEN = new RegExp(
  `<svg((?:[ \\t\\r\\n]+${ATTRIBUTE.source})*)[ \\t\\r\\n]*>`,
)

// Reads a logo SVG from the landing checkout and returns its own viewBox, the
// width and height that viewBox gives, and the markup inside its <svg>
// element, so the banner can nest it at any size in its own coordinates.
export function readLogo(root, file) {
  const source = readFileSync(join(root, file), 'utf8')
  const open = source.match(SVG_OPEN)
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
  const inner = source
    .slice(open.index + open[0].length)
    .replace(/<\/svg>\s*$/, '')
  return { viewBox, width, height, inner }
}
