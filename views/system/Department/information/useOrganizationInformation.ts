import type { Ref } from 'vue'
import type { EntityFormMode } from '@jetlinks-web-core/entity-form'
import { useObjectInformation } from '@jetlinks-web-core/entity-form/useObjectInformation'

const information = new Set(['name', 'describe', 'code', 'type'])

export function useOrganizationInformation(id: Readonly<Ref<string | undefined>>, mode: Readonly<Ref<EntityFormMode>>,
  writable: Readonly<Ref<boolean>>, includeBasic: Readonly<Ref<boolean>>) {
  return useObjectInformation('org', id, mode, writable, includeBasic, information)
}
