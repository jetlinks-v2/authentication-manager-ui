import type { InspectResult } from '@authentication-manager-ui/api/system/thirdPartyUserSync'

function readPath(sample: unknown, path: string): unknown {
  const key = path.trim().replace(/^\$\.?/, '')
  if (!key) return sample
  return key.split('.').reduce<unknown>((value, segment) =>
    value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, segment)
      ? (value as Record<string, unknown>)[segment] : undefined, sample)
}

function scalar(value: unknown) {
  return value != null && typeof value !== 'object' && value !== '***' ? String(value) : ''
}

function option(value: string) {
  return { value, label: value || '$' }
}

function fields(records: unknown[], includeArrays = true) {
  const options = new Map<string, ReturnType<typeof option>>()
  function visit(value: unknown, path: string) {
    if (value == null || value === '***') return
    if (Array.isArray(value) && !includeArrays) return
    if (typeof value !== 'object' || Array.isArray(value)) {
      const key = path || '$'
      if (!options.has(key)) options.set(key, option(key))
      return
    }
    for (const [key, child] of Object.entries(value)) {
      if (!key.includes('.')) visit(child, path ? `${path}.${key}` : key)
    }
  }
  records.forEach(record => visit(record, ''))
  return [...options.values()]
}

export function inspectFields(result: InspectResult | undefined, listPath: string, activeField = 'active') {
  const sample = result?.rawSample
  const list = readPath(sample, listPath.trim() || (Array.isArray(sample) ? '' : 'Resources'))
  const records = Array.isArray(list) ? list : []
  const values = records.map(record => scalar(readPath(record, activeField.trim() || 'active'))).filter(Boolean)
  return {
    paths: (result?.detectedListPaths ?? []).map(path => option(path)),
    fields: fields(records),
    totals: fields([sample], false),
    activeValues: [...new Set(values)].map(value => ({ value, label: value })),
    example: (path: string) => path.trim() ? scalar(readPath(records[0], path)) : '',
  }
}
