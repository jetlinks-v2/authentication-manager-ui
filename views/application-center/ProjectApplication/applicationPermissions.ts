import { computed } from 'vue'
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'
import { useAuthStore } from '@jetlinks-web-core/store/auth'
import { useMenuStore } from '@jetlinks-web-core/store/menu'

export const applicationMenu = 'application-center/ProjectApplication'

export const hasApplicationEditPermission = () => useAuthStore().hasPermission(`${applicationMenu}:update`)

export const useApplicationActionPermissions = () => {
  const auth = useAuthStore()
  return computed(() => ({
    edit: hasApplicationEditPermission(),
    remove: auth.hasPermission(`${applicationMenu}:remove`),
    toggleStatus: auth.hasPermission(`${applicationMenu}:action`),
  }))
}

export type ApplicationActionPermissions = ReturnType<typeof useApplicationActionPermissions>['value']

/** 返回当前项目的列表，避免保留详情 ID、页签或一次性操作参数。 */
export const applicationListLocation = (to: Pick<RouteLocationNormalized, 'params' | 'query'>): RouteLocationRaw => ({
  name: useMenuStore().getMenu(applicationMenu)?.routeName || applicationMenu,
  params: to.params.projectId ? { projectId: to.params.projectId } : {},
  query: { applicationScope: to.query.applicationScope },
  replace: true,
})

/** 宿主先装载菜单按钮，再进入组件路由守卫，直达详情也使用同一编辑授权。 */
export const requireApplicationEdit = (to: RouteLocationNormalized) =>
  hasApplicationEditPermission() || applicationListLocation(to)
