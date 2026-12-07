import { useI18n } from 'vue-i18n'

export function usePersonnelText() {
  const { t, locale } = useI18n()
  const text = (key: string, values: Record<string, string | number> = {}) => t('SystemPersonnel.' + key, values)
  return { text, locale }
}
