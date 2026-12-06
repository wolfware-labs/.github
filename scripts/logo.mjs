import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Reads a logo SVG from the landing checkout and returns its own viewBox and
// the markup inside its <svg> element, so the banner nests it unscaled.
export function readLogo(root, file) {
  const source = readFileSync(join(root, file), 'utf8')
  const open = source.match(/<svg[^>]*>/)
  const viewBox = open?.[0].match(/\sviewBox="([^"]+)"/)?.[1]
  if (!viewBox) throw new Error(`${file}: no viewBox on the <svg> element`)
  const inner = source
    .slice(open.index + open[0].length)
    .replace(/<\/svg>\s*$/, '')
  return { viewBox, inner }
}
