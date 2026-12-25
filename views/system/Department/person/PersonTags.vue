<template>
  <a-popover :open="open" placement="topLeft" @open-change="onOpenChange">
    <template #content>
      <div class="person-tags__all">
        <a-tag v-for="item in items" :key="item.id">{{ item.name }}</a-tag>
      </div>
    </template>
    <div ref="summary" class="person-tags">
      <a-tag v-for="item in items" :key="item.id">{{ item.name }}</a-tag>
    </div>
  </a-popover>
</template>

<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ items: { id: string; name: string }[] }>()
const summary = ref<HTMLElement>()
const open = ref(false)

function onOpenChange(next: boolean) {
  const el = summary.value
  // 换行溢出和单个名称过长都需要展示完整列表。
  open.value = next && !!el && (
    el.scrollHeight > el.clientHeight || Array.from(el.children).some(tag => tag.scrollWidth > tag.clientWidth)
  )
}
</script>

<style scoped lang="less">
.person-tags {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: var(--fs-12);
  line-height: 1.625rem;
  white-space: normal;

  .ant-tag {
    max-width: calc(100% - var(--space-1));
    margin-block: calc(var(--space-1) / 2);
    margin-inline-end: var(--space-1);
    vertical-align: middle;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    // 只有前后都有其他标签时，才可能需要在第二行末尾放省略号。
    &:not(:first-child):not(:last-child) {
      max-width: calc(100% - 1.25em);
    }
  }
}

.person-tags__all {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  max-width: min(24rem, 70vw);
  max-height: min(20rem, 50vh);
  overflow: auto;

  .ant-tag {
    margin: 0;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
</style>
