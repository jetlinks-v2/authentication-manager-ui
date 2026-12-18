import { request, type AxiosService } from '@jetlinks-web/core'
import { createRuntimeNdJson } from '@jetlinks-web-core/utils/ndjson'
import { map } from 'rxjs'
import type { PersonQuery } from './person'

export type DirectoryKind = 'person' | 'organization'
export type SheetFormat = 'xlsx' | 'csv'
export interface ImportRow {
  line: number
  name?: string
  success: boolean
  action?: 'create' | 'link' | 'update' | 'openAccount' | 'skip' | 'sample'
  field?: string
  error?: string
}

export interface ImportProgress {
  stage: 'validating' | 'writing' | 'result' | 'complete'
  processed: number
  total: number
  result?: ImportRow | null
}

const api = request as Pick<AxiosService, 'get' | 'post'>

export async function getDirectorySheet(kind: DirectoryKind, format: SheetFormat, template = true, query?: PersonQuery) {
  const path = template ? `/${kind}/import/template` : `/${kind}/export`
  const options = { hiddenError: true, responseType: 'blob' as const }
  const blob: unknown = !template && kind === 'person'
    ? await api.post<Blob>(`${path}.${format}`, query, options)
    : await api.get<Blob>(`${path}.${format}`, undefined, options)
  if (!(blob instanceof Blob) || !blob.size || /json|html/i.test(blob.type)) throw new Error('Invalid spreadsheet')
  return blob
}

export function importDirectoryFile(kind: DirectoryKind, file: File, preview: boolean) {
  const form = new FormData()
  form.append('file', file, file.name)
  const stream = createRuntimeNdJson()
  stream.interceptors.request.use(config => {
    const headers = new Headers(config.headers)
    // Let fetch provide the multipart boundary while preserving the runtime request context.
    headers.delete('Content-Type')
    return { ...config, headers }
  })
  return stream.post<ImportProgress | { result?: ImportProgress; success?: boolean; status?: number }>(
    `/${kind}/import?preview=${preview}`, form,
  ).pipe(map(response => {
    const item = 'stage' in response ? response : response.result
    if (!('stage' in response) && (response.success === false || (response.status ?? 200) >= 400)) {
      throw new Error('Import failed')
    }
    if (!item || !['validating', 'writing', 'result', 'complete'].includes(item.stage)
      || !Number.isInteger(item.total) || item.total < 1 || item.total > 5000
      || !Number.isInteger(item.processed) || item.processed < 0 || item.processed > item.total) {
      throw new Error('Invalid import progress')
    }
    return item
  }))
}
