<template>
  <j-page-container>
    <FullPage transparent-background show-scroll>
      <main class="basis-page">
        <RegistryComponent page-code="system/basis" code="basic">
          <BasicForm key="basic" />
        </RegistryComponent>
        <RegisterDefaultRoleCard />
      </main>
    </FullPage>
  </j-page-container>
</template>

<script setup lang="ts">
import BasicForm from './Form.vue'
import RegisterDefaultRoleCard from './RegisterDefaultRoleCard.vue'

defineOptions({ name: 'Basis' })
</script>

<style scoped lang="less" src="./index.less"></style>
