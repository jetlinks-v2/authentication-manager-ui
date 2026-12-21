<script lang="ts">
// 兼容已有浏览器验证页；实现与组织选择行为由公共组件持有。
import { OwnershipOrganizationTree } from '../../../components/AssetOwnership'
import { defineComponent, h } from 'vue'

export default defineComponent({
  extends: OwnershipOrganizationTree,
  inheritAttrs: false,
  setup(props, { attrs, slots }) {
    return () => h(OwnershipOrganizationTree, { ...attrs, ...props }, slots)
  },
})
</script>
