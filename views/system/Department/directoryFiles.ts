import { getDirectorySheet, type DirectoryKind, type SheetFormat } from '@authentication-manager-ui/api/system/directoryImport'
import type { PersonQuery } from '@authentication-manager-ui/api/system/person'

export async function downloadSheet(kind: DirectoryKind, format: SheetFormat, template = true, query?: PersonQuery) {
  const blob = await getDirectorySheet(kind, format, template, query)
  const prefix = kind === 'person' ? 'people' : 'organizations'
  downloadFile(blob, `${prefix}${template ? '-template' : ''}.${format}`)
}

export function downloadFile(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

export function downloadCsv(name: string, data: string[][]) {
  // Prevent imported names from turning into spreadsheet formulas after export.
  const cell = (value: string) => `"${(/^[\s\uFEFF]*[=+\-@]/.test(value) ? "'" + value : value).replaceAll('"', '""')}"`
  downloadFile(new Blob(['\uFEFF', data.map(row => row.map(cell).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  }), name)
}
