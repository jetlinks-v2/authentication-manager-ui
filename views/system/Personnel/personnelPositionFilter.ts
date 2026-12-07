import { cloneTerms, type ConditionFilterTerm } from '@jetlinks-web-core/components/ConditionFilter'

export const ALL_POSITIONS = '__all__'
export const UNASSIGNED_POSITION = '__unassigned__'

/** 岗位与条件栏共用一个模型；只替换岗位条件，保留其他字段和有效的嵌套分组。 */
export function withPosition(terms: ConditionFilterTerm[], id: string): ConditionFilterTerm[] {
  const remove = (values: ConditionFilterTerm[]): ConditionFilterTerm[] => values.flatMap(term => {
    if (term.column === 'positionId') return []
    if (!term.terms?.length) return [term]
    const children = remove(term.terms)
    return children.length ? [{ ...term, terms: children as ConditionFilterTerm['terms'] }] : []
  })
  const result = remove(cloneTerms(terms))
  if (id !== ALL_POSITIONS) result.push({ column: 'positionId', termType: id === UNASSIGNED_POSITION ? 'isnull' : 'eq',
    value: id === UNASSIGNED_POSITION ? undefined : id, type: result.length ? 'and' : undefined })
  return result
}

/** 复杂岗位表达式不冒充“全部”；只给单个精确岗位/未分配条件高亮。 */
export function selectedPosition(terms: ConditionFilterTerm[]): string {
  const nested: ConditionFilterTerm[] = []
  const collect = (values: ConditionFilterTerm[]) => values.forEach(term => {
    if (term.column === 'positionId') nested.push(term)
    if (term.terms?.length) collect(term.terms)
  })
  collect(terms)
  if (!nested.length) return ALL_POSITIONS
  if (nested.length !== 1 || !terms.includes(nested[0])) return ''
  const term = nested[0]
  return term.termType === 'isnull' ? UNASSIGNED_POSITION : term.termType === 'eq' ? String(term.value || '') : ''
}
