import type { LocationQuery, LocationQueryRaw } from 'vue-router'

export const DEPARTMENT_MENU = 'system/Department'
export const PERSON_DETAIL_MENU = `${DEPARTMENT_MENU}/person/Detail`
export const DEPARTMENT_POSITION_DETAIL_MENU = `${DEPARTMENT_MENU}/positions/Detail`
export const ALL_ORGANIZATIONS_KEY = '__all-organizations__'
export const UNASSIGNED_ORGANIZATION_KEY = '__unassigned-organization__'
export type EmploymentFilter = 'active' | 'departed'

export function readEmployment(query: LocationQuery): EmploymentFilter {
  return query.employment === 'departed' ? 'departed' : 'active'
}

export function organizationSelection(orgId: string, unassigned?: boolean): string | undefined {
  return unassigned ? UNASSIGNED_ORGANIZATION_KEY : orgId || undefined
}

export function personDetailSource(orgId: string, unassigned: boolean | undefined, employment: EmploymentFilter, positionId?: string): LocationQueryRaw {
  return {
    ...(positionId ? { positionId, departmentId: orgId || undefined } : { id: organizationSelection(orgId, unassigned) }),
    employment: employment === 'departed' ? employment : undefined,
  }
}

export function personDetailReturn(query: LocationQuery) {
  const employment = readEmployment(query) === 'departed' ? 'departed' : undefined
  if (typeof query.positionId === 'string' && query.positionId) {
    return {
      menu: DEPARTMENT_POSITION_DETAIL_MENU,
      params: { id: query.positionId },
      query: { departmentId: typeof query.departmentId === 'string' ? query.departmentId : undefined, tab: 'person', employment },
    }
  }
  return { menu: DEPARTMENT_MENU, query: { id: typeof query.id === 'string' ? query.id : undefined, employment } }
}
