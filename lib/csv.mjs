// Yield physical start lines even for quoted records spanning several lines.
function* records(text) {
  let row = [], field = '', line = 1, start = 1, quoted = false, closed = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === undefined) throw Error(`Line ${start}: unclosed quote`)
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') {
        quoted = false
        closed = true
      } else {
        if (c === '\n' || (c === '\r' && text[i + 1] !== '\n')) line++
        field += c
      }
    } else if (c === ',' || c === '\r' || c === '\n' || c === undefined) {
      row.push(field)
      field = ''
      if (c !== ',') {
        if (row.length > 1 || row[0] || closed) yield { line: start, row }
        if (c === '\r' && text[i + 1] === '\n') i++
        row = []
        start = ++line
      }
      closed = false
    } else if (closed || (c === '"' && field)) {
      throw Error(`Line ${line}: invalid CSV quoting`)
    } else if (c === '"') {
      quoted = true
    } else {
      field += c
    }
  }
}

export function* readCsv(text, required, aliases = {}) {
  const csv = records(text.replace(/^\uFEFF/, ''))
  const header = csv.next().value
  if (!header) throw Error('Empty CSV')
  const keys = header.row.map(name => {
    const key = name.trim().toLowerCase().replace(/[ -]+/g, '_')
    return Object.hasOwn(aliases, key) ? aliases[key] : key
  })
  if (keys.includes('') || new Set(keys).size !== keys.length) {
    throw Error('Blank or duplicate CSV header')
  }
  for (const key of required) {
    if (!keys.includes(key)) throw Error(`Missing column: ${key}`)
  }
  let count = 0
  for (const { line, row } of csv) {
    if (row.length !== keys.length) throw Error(`Line ${line}: wrong column count`)
    yield { line, data: Object.fromEntries(keys.map((k, i) => [k, row[i]])) }
    count++
  }
  if (!count) throw Error('No data rows')
}
