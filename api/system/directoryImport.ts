import { request, type AxiosService } from '@jetlinks-web/core'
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
  return api.post<ImportRow[]>(`/${kind}/import?preview=${preview}`, form, { hiddenError: true })
}
