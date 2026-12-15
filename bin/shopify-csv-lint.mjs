#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { check, markdown } from '../lib/check.mjs'

const usage = 'Usage: shopify-csv-lint <products.csv|-> [--format markdown|json] [--json]'
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      format: { type: 'string', default: 'markdown' },
    },
  })
  if (values.help) {
    console.log(usage)
  } else {
    if (positionals.length !== 1 || !['json', 'markdown'].includes(values.format)) {
      throw Error(usage)
    }
    const [path] = positionals
    const csv = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(path === '-' ? 0 : path))
    const result = check(csv)
    console.log(values.json || values.format === 'json' ? JSON.stringify(result, null, 2) : markdown(result))
    if (result.issues.length) process.exitCode = 1
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
