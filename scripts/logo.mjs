import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Reads a logo SVG from the landing checkout and returns its own viewBox, the
// width and height that viewBox gives, and the markup inside its <svg>
// element, so the banner can nest it at any size in its own coordinates.
export function readLogo(root, file) {
  const source = readFileSync(join(root, file), 'utf8')
  const open = source.match(/<svg[^>]*>/)
  const viewBox = open?.[0].match(/\sviewBox="([^"]+)"/)?.[1]
  if (!viewBox) throw new Error(`${file}: no viewBox on the <svg> element`)
  const numbers = viewBox.trim().split(/[\s,]+/).map(Number)
  const [width, height] = numbers.slice(2)
  if (
    numbers.length !== 4 ||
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
