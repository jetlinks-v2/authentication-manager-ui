export async function copyText(value: string): Promise<void> {
  if (window.isSecureContext && window.navigator.clipboard?.writeText) {
    try {
      await window.navigator.clipboard.writeText(value)
      return
    } catch {}
  }

  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.readOnly = true
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  try {
    textarea.select()
    textarea.setSelectionRange(0, value.length)
    if (!document.execCommand('copy')) throw new Error('copy failed')
  } finally {
    textarea.remove()
  }
}
