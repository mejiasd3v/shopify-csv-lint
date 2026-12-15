import { readCsv } from './csv.mjs'

const aliases = {
  url_handle: 'handle', price: 'variant_price', compare_at_price: 'variant_compare_at_price',
  product_image_url: 'image_src', sku: 'variant_sku',
}
const slots = [1, 2, 3]
const prices = {
  variant_price: 'Variant Price',
  variant_compare_at_price: 'Variant Compare At Price',
  cost_per_item: 'Cost per item',
}

function webImage(value) {
  if (!/^https?:\/\/[^/\s]/i.test(value) || /[\s\\]/.test(value)) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname && !url.username && !url.password)
  } catch {
    return false
  }
}

export function check(text) {
  const issues = []
  if (text.startsWith('\uFEFF')) {
    issues.push({ line: 1, code: 'utf8_bom', field: 'Header', message: 'Save as UTF-8 without a BOM.' })
  }
  const products = new Map()
  let rows = 0, variants = 0
  for (const { line, data } of readCsv(text, ['handle'], aliases)) {
    rows++
    const flag = (code, field, message) => issues.push({ line, code, field, message })
    const handle = data.handle
    if (!handle.trim()) {
      flag('missing_handle', 'Handle', 'Supply a product handle.')
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(handle)) {
      flag('invalid_handle', 'Handle', 'Use lowercase letters, digits and single hyphens.')
    }

    for (const [key, field] of Object.entries(prices)) {
      if (data[key] && !/^\d+(?:\.\d{1,2})?$/.test(data[key])) {
        flag('invalid_price', field, 'Use a nonnegative amount like 19.99 without a currency symbol.')
      }
    }
    if (data.image_src && !webImage(data.image_src)) {
      flag('invalid_image_src', 'Image Src', 'Use an absolute HTTP or HTTPS image URL without credentials.')
    }
    if (data.status && !['active', 'draft', 'archived'].includes(data.status)) {
      flag('invalid_status', 'Status', 'Use active, draft or archived.')
    }

    // An additional photo can have a handle but no SKU, price or options.
    const values = slots.map(n => data[`option${n}_value`]?.trim() ?? '')
    const labels = slots.map(n => data[`option${n}_name`]?.trim() ?? '')
    if (!values.some(Boolean) && !labels.some(Boolean) && !data.variant_sku &&
        !data.variant_price && !data.title && data.image_src) continue
    variants++
    if (!handle.trim()) continue
    if (!products.has(handle)) products.set(handle, { names: [], seen: new Map() })
    const { names, seen } = products.get(handle)

    for (const n of slots) {
      const index = n - 1
      const label = labels[index]
      const field = `Option${n} Name`
      if (label && !names[index]) names[index] = { label, line }
      if (label && label !== names[index].label) {
        flag('option_name_mismatch', field, `Match the name on line ${names[index].line}.`)
      } else if (values[index] && !names[index]) {
        flag('missing_option_name', field, 'Supply a name on the first row using this option.')
      }
    }
    const key = JSON.stringify(values.map(value => value.toLowerCase()))
    if (seen.has(key)) {
      flag('duplicate_variant', 'Option values', `Same handle and option values as line ${seen.get(key)}.`)
    } else {
      seen.set(key, line)
    }
  }
  return { rows, variants, issues }
}

export function markdown({ rows, variants, issues }) {
  return [
    '# Shopify product CSV check', '',
    `Rows: ${rows} · Variant rows: ${variants} · Findings: ${issues.length}`, '',
    ...issues.map(({ line, field, code, message }) =>
      `- Line ${line} · ${field} · \`${code}\` — ${message}`),
    ...(issues.length ? [] : ['No findings.']),
  ].join('\n')
}
