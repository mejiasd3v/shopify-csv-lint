import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { check } from '../lib/check.mjs'

const fixture = name => readFileSync(new URL(`../fixtures/${name}.csv`, import.meta.url), 'utf8')
const bin = fileURLToPath(new URL('../bin/shopify-csv-lint.mjs', import.meta.url))
const run = (input, ...args) => spawnSync(process.execPath, [bin, '-', ...args], { input, encoding: 'utf8' })

test('continuation rows inherit labels and additional images are not variants', () => {
  assert.deepEqual(check(fixture('variants')), { rows: 5, variants: 3, issues: [] })
})

test('broken products flag each option name, invalid cells and the first duplicate line', () => {
  const { issues } = check(fixture('broken-variants'))
  assert.deepEqual(issues.map(i => [i.line, i.code]), [
    [3, 'invalid_price'], [3, 'invalid_image_src'], [3, 'invalid_status'],
    [3, 'option_name_mismatch'], [3, 'option_name_mismatch'], [3, 'option_name_mismatch'],
    [4, 'duplicate_variant'], [5, 'invalid_handle'], [6, 'missing_handle'],
  ])
  assert.deepEqual(issues.slice(3, 6).map(i => i.field), ['Option1 Name', 'Option2 Name', 'Option3 Name'])
  assert.match(issues[6].message, /line 2/)
})

test('blank first option name with a value is actionable', () => {
  const { issues } = check('Handle,Option1 Value\ntee,S')
  assert.equal(issues[0].code, 'missing_option_name')
})

test('duplicates use all three values per handle, even across nonadjacent lines', () => {
  const { issues } = check([
    'Handle,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Option3 Name,Option3 Value',
    'tee,Size,M,Color,Blue,Fit,Boxy',
    'tee,,M,,Blue,,Slim',
    'hat,Size,M,Color,Blue,Fit,Boxy',
    'tee,,m,,blue,,Boxy',
  ].join('\n'))
  assert.deepEqual(issues.map(i => [i.line, i.code]), [[5, 'duplicate_variant']])
})

test('handles must be present and slug-shaped, including surrounding whitespace', () => {
  for (const handle of [' bad', 'bad ', '-a', 'a--b', 'bad_here', 'A', 'a/b']) {
    assert.equal(check(`Handle,Title\n${handle},Test`).issues[0].code, 'invalid_handle')
  }
  assert.throws(() => check('Title,Status\nMug,active'), /Missing column: handle/)
  assert.equal(check('URL handle,Title\na-2,Test').issues.length, 0)
})

test('price checks include cost and compare-at columns without currency coercion', () => {
  const { issues } = check('Handle,Price,Compare-at price,Cost per item\na,$12,"10,50",-3\nb,0,9.95,1.2')
  assert.deepEqual(issues.map(i => i.field), ['Variant Price', 'Variant Compare At Price', 'Cost per item'])
})

test('only absolute web URLs without embedded credentials pass', () => {
  for (const src of ['x.jpg', '//example.org/x', 'ftp://example.org/a', 'https://', 'https://a b', 'https://user@example.org/a']) {
    assert.equal(check(`Handle,Image Src\na,${src}`).issues[0].code, 'invalid_image_src')
  }
  assert.deepEqual(check('Handle,Product image URL\na,http://example.org/a.jpg?x=1').issues, [])
})

test('quoted newlines and escaped quotes preserve physical line references', () => {
  const { issues } = check('Handle,Title,Status\r\na,"a ""large""\r\nmug",active\r\nb,Hat,bad')
  assert.deepEqual(issues.map(i => [i.line, i.code]), [[4, 'invalid_status']])
})

test('CSV structure errors fail instead of shifting cells', () => {
  for (const csv of ['', 'Handle\n', 'Handle,URL handle\na,b', 'Handle\n"a', 'Handle\na,b', 'Handle\n"a"x']) {
    assert.throws(() => check(csv))
  }
})

test('CLI detects UTF-8 BOM, keeps the header usable and produces JSON', () => {
  const review = run(fixture('broken-bom'), '--json')
  assert.equal(review.status, 1)
  assert.deepEqual(JSON.parse(review.stdout).issues.map(i => i.code), ['utf8_bom', 'invalid_price', 'invalid_image_src'])
})

test('CLI exits 0 for clean Markdown and 2 for invalid UTF-8 or usage', () => {
  const clean = run(fixture('variants'))
  assert.equal(clean.status, 0)
  assert.match(clean.stdout, /No findings/)
  assert.equal(run(Buffer.from([0xff, 0xfe])).status, 2)
  assert.equal(run('', '--format', 'xml').status, 2)
})
