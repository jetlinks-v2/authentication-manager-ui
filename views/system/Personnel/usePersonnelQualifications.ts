import { ref } from 'vue'
import { personnelApi, type QualificationCertificate, type Qualifications } from '../../../api/system/personnel'
import { usePersonnelText } from './usePersonnelText'

export function usePersonnelQualifications(id: string, complete: () => void) {
  const { text: translate } = usePersonnelText()
  const text = (key: string) => translate('qualifications.' + key)
  const model = ref<Qualifications>()
  const error = ref('')
  const loading = ref(true)
  const saving = ref(false)
  const report = (reason: unknown, fallback: string) => { error.value = reason instanceof Error ? reason.message : text(fallback) }

  personnelApi.qualification(id).then(value => { model.value = value })
    .catch(reason => report(reason, 'loadFailed')).finally(() => { loading.value = false })

  function add() {
    model.value?.qualifications.certificates.push({ type: '', number: '', expiresOn: '', enabled: true })
  }
  function remove(index: number) { model.value?.qualifications.certificates.splice(index, 1) }

  async function save() {
    if (!model.value || saving.value) return
    error.value = ''
    const qualifications = model.value.qualifications
    if (qualifications.certificates.some(cert => !cert.type.trim() || !cert.number.trim() || !cert.expiresOn)) {
      error.value = text('requiredCertificate')
      return
    }
    saving.value = true
    try {
      await personnelApi.saveQualification(id, { version: model.value.version, qualifications: {
        ...qualifications,
        skills: [...new Set(qualifications.skills.map(skill => skill.trim()).filter(Boolean))],
        certificates: qualifications.certificates.map(cert => ({ ...cert, type: cert.type.trim(), number: cert.number.trim() })),
      } })
      complete()
    } catch (reason) {
      report(reason, 'saveFailed')
    } finally {
      saving.value = false
    }
  }

  function certificateState(certificate: QualificationCertificate) {
    const format = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })
    const today = format.format(Date.now())
    const soon = format.format(Date.now() + 30 * 86400000)
    if (!certificate.enabled) return { label: text('disabled'), color: 'default' }
    if (certificate.expiresOn < today) return { label: text('expired'), color: 'error' }
    if (certificate.expiresOn <= soon) return { label: text('expiring'), color: 'warning' }
    return { label: text('valid'), color: 'success' }
  }
  return { text, model, error, loading, saving, add, remove, save, certificateState }
}
