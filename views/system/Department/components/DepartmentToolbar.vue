<template>
  <div class="department-toolbar">
    <div class="department-toolbar__filters"><slot /></div>
    <div v-if="$slots.actions" class="department-toolbar__actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.department-toolbar,
.department-toolbar__filters,
.department-toolbar__actions { display: flex; align-items: center; flex-wrap: wrap; min-width: 0; }
.department-toolbar { width: 100%; justify-content: space-between; gap: .5rem 1rem; }
.department-toolbar__filters {
  flex: 1 1 22rem;
  gap: .5rem;
}
.department-toolbar__actions { gap: .375rem; margin-inline-start: auto; }
.department-toolbar__filters :deep(.department-toolbar-search) {
  flex: 1 1 22rem;
  min-width: 0;
  max-width: min(100%, 36rem);
}
.department-toolbar__actions :deep(.ownership-primary:not([disabled])) {
  color: var(--shell-surface-solid, #fff);
  border-color: transparent;
  background: var(--shell-sider-active-bg, #25223f);
}
</style>
