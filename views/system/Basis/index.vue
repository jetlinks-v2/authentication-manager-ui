<template>
  <main class="basis-page">
    <RegistryComponent page-code="system/basis" code="basic">
      <BasicForm key="basic" />
    </RegistryComponent>
  </main>
</template>

<script setup lang="ts">
import BasicForm from './Form.vue'

defineOptions({ name: 'Basis' })
</script>

<style scoped lang="less" src="./index.less"></style>
