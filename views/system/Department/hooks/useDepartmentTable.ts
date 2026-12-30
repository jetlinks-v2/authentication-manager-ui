import { ref, type Ref } from 'vue'

/** ProTable aborts the previous signal even when an older API cannot cancel its HTTP request. */
export function useDepartmentTable<Query, Response>(
  request: (query: Query, context: { signal: AbortSignal }) => Promise<Response>,
  loadError: Ref<boolean> = ref(false),
) {
  const loadedSuccessfully = ref(false)
  async function requestPage(query: Query, context: { signal: AbortSignal }) {
    loadedSuccessfully.value = false
    loadError.value = false
    const response = await request(query, context)
    if (!context.signal.aborted) loadedSuccessfully.value = Boolean((response as { success?: boolean })?.success)
    return response
  }
  return { loadError, loadedSuccessfully, requestPage }
}
