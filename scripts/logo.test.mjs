import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readLogo } from './logo.mjs'

function withLogo(source, run) {
  const dir = mkdtempSync(join(tmpdir(), 'logo-'))
  try {
    mkdirSync(join(dir, 'public'))
    writeFileSync(join(dir, 'public/a.svg'), source)
    return run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('returns the logo own viewBox and its inner markup', () => {
  const source =
    '<?xml version="1.0"?><!DOCTYPE svg><svg width="100%" viewBox="0 0 12 34" xmlns="x"><path d="M0"/></svg>\n'
  withLogo(source, (dir) => {
    assert.deepEqual(readLogo(dir, 'public/a.svg'), {
      viewBox: '0 0 12 34',
      inner: '<path d="M0"/>',
    })
  })
})

test('a viewBox that is not the first attribute is found', () => {
  withLogo('<svg xmlns="x" viewBox="0 0 5 6"><g/></svg>', (dir) => {
    assert.equal(readLogo(dir, 'public/a.svg').viewBox, '0 0 5 6')
  })
})

test('a logo without a viewBox is an error naming the file', () => {
  withLogo('<svg xmlns="x"><g/></svg>', (dir) => {
    assert.throws(() => readLogo(dir, 'public/a.svg'), /public\/a\.svg.*viewBox/)
  })
})
