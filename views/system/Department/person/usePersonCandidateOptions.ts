import { onScopeDispose, ref } from 'vue'
import { useDebounceFn } from '@vueuse/core'

export interface CandidateOption { value: string; label: string; disabled?: boolean }
export type CandidateQuery = (keyword: string, pageIndex: number) =>
  Promise<{ data: CandidateOption[]; total: number }>

export const candidatePageSize = 30

export function usePersonCandidateOptions(props: { query: CandidateQuery }) {
  const options = ref<CandidateOption[]>([])
  const loading = ref(false)
  const failed = ref(false)
  let version = 0
  let keyword = ''
  let nextPage = 0
  let total = 0

  async function load(request: number) {
    if (request !== version) return
    try {
      const result = await props.query(keyword, nextPage)
      if (request !== version) return
      options.value = [...options.value, ...result.data]
      total = result.total
      nextPage++
    } catch {
      if (request === version) failed.value = true
    } finally {
      if (request === version) loading.value = false
    }
  }
  const loadFirstPage = useDebounceFn(load, 220)

  function search(value: string) {
    keyword = value.trim()
    nextPage = 0
    total = 0
    failed.value = false
    loading.value = true
    options.value = []
    void loadFirstPage(++version)
  }

  function open(visible: boolean) {
    if (visible) search('')
  }

  function scroll(event: Event) {
    const viewport = event.target
    if (!(viewport instanceof HTMLElement) || loading.value || options.value.length >= total) return
    if (viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight > 24) return
    failed.value = false
    loading.value = true
    void load(version)
  }

  onScopeDispose(() => { version++ })
  return { options, loading, failed, open, search, scroll }
}
