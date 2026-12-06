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

test("returns the logo's own viewBox, its size and its inner markup", () => {
  const source =
    '<?xml version="1.0"?><!DOCTYPE svg><svg width="100%" viewBox="0 0 12 34" xmlns="x"><path d="M0"/></svg>\n'
  withLogo(source, (dir) => {
    assert.deepEqual(readLogo(dir, 'public/a.svg'), {
      viewBox: '0 0 12 34',
      width: 12,
      height: 34,
      inner: '<path d="M0"/>',
    })
  })
})

test('a viewBox separated by commas gives the same size', () => {
  withLogo('<svg viewBox="0,0,1249,429"><g/></svg>', (dir) => {
    const { width, height } = readLogo(dir, 'public/a.svg')
    assert.deepEqual([width, height], [1249, 429])
  })
})

test('a viewBox without four finite numbers and a positive size is an error naming the file', () => {
  for (const viewBox of [
    '0 0 0 10',
    '0 0 10 0',
    '0 0 10 -5',
    '0 0 10',
    '0 0 a 10',
    '0 0 10 10 10',
    '0 0 Infinity 10',
    '0 0 1e400 10',
    'a b 10 10',
    '0x0 0 10 10',
    '0b1 0 10 10',
    '0 0 0x10 10',
    '0,,0,10,10',
    '0 0 10 10,',
    '0\u00a00 10 10',
    '\ufeff0 0 10 10',
    '0 0 10\u202810',
    '0\u00a0,0,10,10',
    '0,\u00a00,10,10',
  ]) {
    withLogo(`<svg viewBox="${viewBox}"><g/></svg>`, (dir) => {
      assert.throws(
        () => readLogo(dir, 'public/a.svg'),
        /public\/a\.svg.*viewBox/,
        viewBox,
      )
    })
  }
})

test('every number form the SVG grammar allows is read', () => {
  for (const [viewBox, size] of [
    ['-5 -5 10 10', [10, 10]],
    ['.5 +1 1e2 10', [100, 10]],
    ['0 , 0 , 7.5E1 4.', [75, 4]],
    ['  0\t0\n12 34  ', [12, 34]],
  ]) {
    withLogo(`<svg viewBox="${viewBox}"><g/></svg>`, (dir) => {
      const { width, height } = readLogo(dir, 'public/a.svg')
      assert.deepEqual([width, height], size, viewBox)
    })
  }
})

test('a viewBox that is not the first attribute is found', () => {
  withLogo('<svg xmlns="x" viewBox="0 0 5 6"><g/></svg>', (dir) => {
    assert.equal(readLogo(dir, 'public/a.svg').viewBox, '0 0 5 6')
  })
})

test('a viewBox in either quote style, with spaces around =, is read', () => {
  for (const source of [
    "<svg viewBox='0 0 5 6'><g/></svg>",
    '<svg viewBox = "0 0 5 6"><g/></svg>',
    "<svg\n  viewBox\n=\n'0 0 5 6'><g/></svg>",
  ]) {
    withLogo(source, (dir) => {
      assert.equal(readLogo(dir, 'public/a.svg').viewBox, '0 0 5 6', source)
    })
  }
})

test('a > inside an attribute value does not end the <svg> tag', () => {
  for (const source of [
    '<svg aria-label="a > b" viewBox="0 0 5 6"><g/></svg>',
    "<svg viewBox='0 0 5 6' aria-label='a > b'><g/></svg>",
    '<svg viewBox="0 0 5 6"\n><g/></svg>',
  ]) {
    withLogo(source, (dir) => {
      const { viewBox, inner } = readLogo(dir, 'public/a.svg')
      assert.deepEqual([viewBox, inner], ['0 0 5 6', '<g/>'], source)
    })
  }
})

test('an <svg> inside a comment, processing instruction or DOCTYPE is not the logo', () => {
  for (const prolog of [
    '<!-- was <svg viewBox="0 0 1 1"> -->',
    '<?note <svg viewBox="0 0 1 1"> ?>',
    `<!DOCTYPE svg SYSTEM "a>b<svg viewBox='0 0 1 1'>">`,
    `<!DOCTYPE svg PUBLIC '-//a' 'b > c'>`,
    `<!DOCTYPE svg SYSTEM 'x"<svg viewBox="0 0 1 1">'>`,
  ]) {
    withLogo(`${prolog}<svg viewBox="0 0 5 6"><g/></svg>`, (dir) => {
      const { viewBox, inner } = readLogo(dir, 'public/a.svg')
      assert.deepEqual([viewBox, inner], ['0 0 5 6', '<g/>'], prolog)
    })
  }
})

test('a DOCTYPE with an internal subset is an error naming the file', () => {
  for (const prolog of [
    '<!DOCTYPE svg [ <!ENTITY a "x"> ]>',
    `<!DOCTYPE svg [ <!ENTITY a "]"> <!ENTITY b "<svg viewBox='0 0 1 1'>"> ]>`,
    `<!DOCTYPE svg [ <!-- ] --> <!ENTITY b "<svg viewBox='0 0 1 1'>"> ]>`,
  ]) {
    withLogo(`${prolog}<svg viewBox="0 0 5 6"><g/></svg>`, (dir) => {
      assert.throws(
        () => readLogo(dir, 'public/a.svg'),
        /public\/a\.svg.*internal DOCTYPE subset/,
        prolog,
      )
    })
  }
})

test('an unclosed comment, processing instruction or DOCTYPE runs to the end of the file', () => {
  for (const prolog of [
    '<!-- was ',
    '<?note ',
    '<!DOCTYPE svg SYSTEM "a ',
    "<!DOCTYPE svg SYSTEM 'a ",
  ]) {
    withLogo(`${prolog}<svg viewBox="0 0 5 6"><g/></svg>`, (dir) => {
      assert.throws(() => readLogo(dir, 'public/a.svg'), /no viewBox/, prolog)
    })
  }
})

test('a [ inside an unclosed DOCTYPE literal is not an internal subset', () => {
  withLogo('<!DOCTYPE svg SYSTEM "a [', (dir) => {
    assert.throws(() => readLogo(dir, 'public/a.svg'), /no viewBox/)
  })
})

test('an unclosed DOCTYPE full of quoted literals is refused at once', () => {
  withLogo(`<!DOCTYPE ${'"a" \'b\' '.repeat(50000)}`, (dir) => {
    const start = performance.now()
    assert.throws(() => readLogo(dir, 'public/a.svg'), /no viewBox/)
    assert.ok(performance.now() - start < 1000, 'took a second or more')
  })
})

test('an attribute that only ends in viewBox is not the viewBox', () => {
  withLogo('<svg data-viewBox="0 0 1 1" viewBox="0 0 5 6"><g/></svg>', (dir) => {
    assert.equal(readLogo(dir, 'public/a.svg').viewBox, '0 0 5 6')
  })
})

test('a self-closing <svg/> is refused as an empty logo, not as a missing viewBox', () => {
  for (const source of ['<svg viewBox="0 0 5 6"/>', "<svg viewBox='0 0 5 6' />"]) {
    withLogo(source, (dir) => {
      assert.throws(
        () => readLogo(dir, 'public/a.svg'),
        /public\/a\.svg: the <svg> element is empty/,
        source,
      )
    })
  }
})

test('an <svg> with nothing but blanks or comments inside is refused as empty', () => {
  for (const body of ['', ' \n ', '<!-- nothing -->']) {
    withLogo(`<svg viewBox="0 0 5 6">${body}</svg>`, (dir) => {
      assert.throws(
        () => readLogo(dir, 'public/a.svg'),
        /public\/a\.svg: the <svg> element is empty/,
        body,
      )
    })
  }
})

test('a comment or processing instruction after </svg> stays out of the inner markup', () => {
  for (const tail of ['\n<!-- exported by tool -->\n', '<?pi x?>', '<!-- </svg> -->']) {
    withLogo(`<svg viewBox="0 0 5 6"><g/></svg>${tail}`, (dir) => {
      assert.equal(readLogo(dir, 'public/a.svg').inner, '<g/>', tail)
    })
  }
})

test('a closing </svg > with whitespace ends the root, not a nested <svg>', () => {
  for (const close of ['</svg >', '</svg\n>']) {
    withLogo(`<svg viewBox="0 0 5 6"><svg><g/></svg><g/>${close}`, (dir) => {
      assert.equal(readLogo(dir, 'public/a.svg').inner, '<svg><g/></svg><g/>', close)
    })
  }
})

test('an <svg> that is never closed is an error naming the file', () => {
  for (const source of [
    '<svg viewBox="0 0 5 6"><g/>',
    '<svg aria-label="</svg>" viewBox="0 0 5 6"><g/>',
  ]) {
    withLogo(source, (dir) => {
      assert.throws(
        () => readLogo(dir, 'public/a.svg'),
        /public\/a\.svg: no <\/svg>/,
        source,
      )
    })
  }
})

test('markup text inside a CDATA section is not read as markup', () => {
  const style = '<style><![CDATA[ <!DOCTYPE x [ ]]></style>'
  withLogo(`<svg viewBox="0 0 5 6">${style}<g/></svg>`, (dir) => {
    assert.equal(readLogo(dir, 'public/a.svg').inner, `${style}<g/>`)
  })
  for (const source of [
    '<svg viewBox="0 0 5 6"><style><![CDATA[content:"</svg>"]]></style><g/>',
    '<svg viewBox="0 0 5 6"><g/><![CDATA[ </svg>',
    '<svg viewBox="0 0 5 6"><style><![CDATA[ g[id]>path{} </svg> ]]></style><g/>',
  ]) {
    withLogo(source, (dir) => {
      assert.throws(
        () => readLogo(dir, 'public/a.svg'),
        /public\/a\.svg: no <\/svg>/,
        source,
      )
    })
  }
})

test('a logo without a viewBox is an error naming the file', () => {
  withLogo('<svg xmlns="x"><g/></svg>', (dir) => {
    assert.throws(() => readLogo(dir, 'public/a.svg'), /public\/a\.svg.*viewBox/)
  })
})
