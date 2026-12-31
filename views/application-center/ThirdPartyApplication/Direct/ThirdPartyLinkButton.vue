<template>
  <a-tooltip v-if="failed" :title="t('ThirdPartyApplication.links.retry')">
    <a-button :aria-label="t('ThirdPartyApplication.links.retry')" @click="retry">
      <template #icon><AIcon type="ReloadOutlined" /></template>
    </a-button>
  </a-tooltip>
  <a-button v-else-if="targets.length === 1" class="link-button" type="primary" shape="round"
    :title="targets[0].name" :href="targets[0].url" target="_blank" rel="noopener noreferrer">
    <span class="link-label">{{ t('ThirdPartyApplication.links.goTo', { name: targets[0].name }) }}</span>
  </a-button>
  <a-dropdown v-else-if="targets.length" :trigger="['click']" placement="bottomRight">
    <a-button class="link-button" type="primary" shape="round" aria-haspopup="menu">
      <span class="link-label">{{ t('ThirdPartyApplication.links.launch') }}</span>
      <AIcon type="DownOutlined" />
    </a-button>
    <template #overlay>
      <a-menu>
        <a-menu-item v-for="target in targets" :key="target.id">
          <a :href="target.url" target="_blank" rel="noopener noreferrer">{{ target.name }}</a>
        </a-menu-item>
      </a-menu>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ThirdPartyPoint } from '@jetlinks-web-core/utils/thirdPartyLinkPoints'
import { useThirdPartyLinkTargets } from './thirdPartyLinks'

const props = defineProps<{ point: ThirdPartyPoint }>()
const { t } = useI18n()
const { targets, failed, retry } = useThirdPartyLinkTargets(() => props.point)
</script>

<style scoped lang="less">
.link-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: min(13rem, 100%);
  &, &:hover, &:focus-visible {
    text-decoration: none;
  }
}

.link-label {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
