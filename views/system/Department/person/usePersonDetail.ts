import { ref, watch, type Ref } from 'vue'
import { isAxiosError } from 'axios'
import { getPersonDetail, type PersonDetail } from '@authentication-manager-ui/api/system/person'

type PersonDetailState = { kind: 'loading' | 'forbidden' | 'missing' | 'failed' } | { kind: 'ready'; person: PersonDetail }

function errorKind(status: unknown) {
  return Number(status) === 403 ? 'forbidden' : Number(status) === 404 ? 'missing' : 'failed'
}

export function usePersonDetail(id: Readonly<Ref<string | undefined>>, canView: Readonly<Ref<boolean>>) {
  const state = ref<PersonDetailState>({ kind: 'loading' })
  const revision = ref(0)
  watch([id, canView, revision], async ([personId, allowed], _, onCleanup) => {
    if (!allowed || !personId) {
      state.value = { kind: allowed ? 'missing' : 'forbidden' }
      return
    }

    state.value = { kind: 'loading' }
    const request = new AbortController()
    onCleanup(() => request.abort())
    try {
      const response = await getPersonDetail(personId, request.signal)
      if (request.signal.aborted) return
      if (!response?.success) state.value = { kind: errorKind(response?.status) }
      else state.value = response.result?.id === personId ? { kind: 'ready', person: response.result } : { kind: 'missing' }
    } catch (error) {
      if (!request.signal.aborted) state.value = { kind: errorKind(isAxiosError(error) ? error.response?.status : undefined) }
    }
  }, { immediate: true })

  return { state, retry: () => revision.value++ }
}
