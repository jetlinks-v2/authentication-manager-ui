import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { objectCapabilitiesApi } from '@jetlinks-web-core/object-capability/api'
import { useDataCapabilityRequest } from '@jetlinks-web-core/data-capability/request'
import { objectMembers } from '@jetlinks-web-core/object-capability/metadata'
import { objectFormValueType, objectPropertyEdit } from '@jetlinks-web-core/object-capability/editing'
import { bindEntityProperties } from '@jetlinks-web-core/entity-form'
import type { FormMetadataBinding, FormValues } from '@jetlinks-web-core/components/Form'
import type { PropertyEditMapping } from '@jetlinks-web-core/object-capability/types'
import type { EntityFormMode } from '@jetlinks-web-core/entity-form'

const information = new Set(['name', 'describe', 'code', 'type'])

/** The organization owns IO and one declared write delegate; contributed editors only change drafts. */
export function useOrganizationInformation(id: Readonly<Ref<string | undefined>>, mode: Readonly<Ref<EntityFormMode>>,
  writable: Readonly<Ref<boolean>>, includeBasic: Readonly<Ref<boolean>>) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const bindings = shallowRef<FormMetadataBinding[]>([])
  const values = shallowRef<FormValues>({})
  const grants = shallowRef(new Set<string>())
  const loading = ref(false), error = ref('')
  let generation = 0
  let controller: AbortController | undefined
  let delegate: PropertyEditMapping | undefined
  const access = computed(() => Object.fromEntries(bindings.value.map(binding =>
    [binding.key, writable.value && grants.value.has(binding.key) ? 'write' as const : 'read' as const])))

  async function load() {
    const token = ++generation
    controller?.abort(); controller = new AbortController()
    const currentId = id.value
    loading.value = true; error.value = ''
    if (mode.value !== 'create' && !currentId) { loading.value = false; return }
    try {
      const models = await api.models('org', mode.value === 'create' ? undefined : currentId, controller.signal)
      const members = objectMembers('org', models)
      const next: FormMetadataBinding[] = [], nextValues: FormValues = {}, allowed = new Set<string>()
      const declared = models.find(model => model.identity)?.metadata.expands?.entityEdit as PropertyEditMapping | undefined
      const target = Array.isArray(declared?.inputPath) ? declared : undefined
      for (const model of models) {
        const extension = model.metadata.expands?.entityExtension as { sourceOperations?: Record<string, 'create' | 'update'> } | undefined
        if (!model.identity && !extension) continue
        const properties = (model.metadata.properties || []).filter(property =>
          property.id.startsWith('customFields.') || includeBasic.value && model.identity && information.has(property.id))
        const entries = bindEntityProperties(properties.map(property => ({ ...property, valueType: objectFormValueType(property.valueType) })), model.providerId)
        for (const binding of entries) {
          if (mode.value === 'create') binding.operation = 'create'
          else if (binding.path[0] === 'customFields') binding.operation = extension?.sourceOperations?.[binding.path[1]]
          const member = members.find(member => member.ref.providerId === model.providerId && member.ref.kind === 'property' && member.ref.id === binding.property.id)
          const edit = member && objectPropertyEdit(member, members)
          if (target && edit && edit.providerId === target.providerId && edit.command === target.command
            && JSON.stringify(edit.inputPath) === JSON.stringify([...target.inputPath, ...binding.path])) {
            allowed.add(binding.key)
          }
          next.push(binding)
        }
        if (mode.value !== 'create' && currentId && properties.length) {
          const rows = await api.properties({ type: 'org', id: currentId }, model.providerId, properties.map(property => property.id), controller.signal)
          for (const row of rows) {
            const binding = entries.find(binding => binding.property.id === row.property)
            if (binding) assign(nextValues, binding.path, row.value)
          }
        }
      }
      if (token !== generation) return
      delegate = allowed.size ? target : undefined
      bindings.value = next; values.value = nextValues; grants.value = allowed
    } catch (cause) {
      if (token === generation) error.value = cause instanceof Error ? cause.message : String(cause)
    } finally { if (token === generation) loading.value = false }
  }

  async function save(patch: FormValues) {
    const currentId = id.value, token = generation, target = delegate
    if (!currentId || !target || !writable.value || loading.value || error.value) throw new Error('Organization information is not writable')
    if (!Object.keys(patch).length) return
    const input: FormValues = target.inputPath.length ? {} : patch
    if (target.inputPath.length) assign(input, target.inputPath, patch)
    await api.command({ type: 'org', id: currentId }, target.providerId, target.command, input, false)
    if (token === generation) await load()
  }

  watch([id, mode], () => { bindings.value = []; values.value = {}; grants.value = new Set(); delegate = undefined; void load() }, { immediate: true })
  onBeforeUnmount(() => { generation++; controller?.abort() })
  return { bindings, values, access, loading, error, load, save }
}

function assign(target: FormValues, path: readonly string[], value: unknown) {
  if (!path.length) throw new Error('An explicit input path is required')
  for (const part of path.slice(0, -1)) {
    if (!Object.hasOwn(target, part)) Object.defineProperty(target, part, { value: {}, enumerable: true, configurable: true, writable: true })
    const child = target[part]
    if (!child || typeof child !== 'object' || Array.isArray(child)) throw new Error('Overlapping field paths')
    target = child as FormValues
  }
  Object.defineProperty(target, path.at(-1)!, { value, enumerable: true, configurable: true, writable: true })
}
