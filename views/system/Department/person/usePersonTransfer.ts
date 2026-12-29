import { computed, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onlyMessage } from '@jetlinks-web-core/utils'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import {
  assignPerson, queryPersonByUser, queryPersons, searchPersonUserCandidates, type PersonQuery, type PersonScope,
} from '@authentication-manager-ui/api/system/person'
import { personPermissions } from './permissions'
import { candidatePageSize } from './usePersonCandidateOptions'

export function usePersonTransfer(scope: PersonScope, onSaved: () => void) {
  const { t } = useI18n()
  const auth = useAuthStore()
  const selected = ref<string>()
  const source = ref<'person' | 'user'>('person')
  const canUseAccounts = computed(() => auth.hasPermission([personPermissions.viewUsers, personPermissions.bindUser]))
  const saving = ref(false)
  const error = ref<string>()
  let disposed = false
  onScopeDispose(() => { disposed = true })

  watch(source, () => {
    selected.value = undefined
    error.value = undefined
  })
  watch(canUseAccounts, allowed => {
    if (!allowed) source.value = 'person'
  })

  async function findPeople(keyword: string, pageIndex: number) {
    const terms: NonNullable<PersonQuery['terms']> = []
    if (keyword) terms.push({ column: 'name', termType: 'like', value: `%${keyword}%` })
    const { result } = await queryPersons({ excludePositionId: scope.positionId }, {
      pageIndex, pageSize: candidatePageSize, sorts: [{ name: 'name', order: 'asc' }, { name: 'id', order: 'asc' }],
      terms,
    })
    return { total: result.total, data: result.data.map(person => ({ value: person.id, label: person.name })) }
  }

  async function findAccounts(keyword: string, pageIndex: number) {
    if (!canUseAccounts.value) return { total: 0, data: [] }
    const { result } = await searchPersonUserCandidates(keyword, pageIndex, candidatePageSize)
    return {
      total: result.total,
      data: result.data.map(user => {
        const name = user.name ? `${user.name} (${user.username})` : user.username
        return {
          value: user.id, disabled: !user.linked,
          label: user.linked ? name : t('Department.person.unlinkedOption', { name }),
        }
      }),
    }
  }

  async function submit() {
    if (disposed || saving.value || !selected.value || !scope.positionId || !auth.hasPermission(personPermissions.save)) return
    error.value = undefined
    saving.value = true
    try {
      let personId = selected.value
      if (source.value === 'user') {
        if (!canUseAccounts.value) return
        // Resolve the account through the permission-scoped reverse relation before adding the position.
        const { result } = await queryPersonByUser(personId, scope.positionId)
        if (disposed) return
        const person = result.data[0]
        if (!person) {
          error.value = 'Department.person.accountPersonUnavailable'
          return
        }
        personId = person.id
      }
      if (!await assignPerson(personId, scope)) {
        error.value = 'Department.person.transferFailed'
        return
      }
      if (disposed) return
      onlyMessage(t('Department.person.transferred'))
      onSaved()
    } catch {
      if (!disposed) error.value = 'Department.person.transferFailed'
    } finally {
      saving.value = false
    }
  }

  return { t, selected, source, canUseAccounts, saving, error, findPeople, findAccounts, submit }
}
