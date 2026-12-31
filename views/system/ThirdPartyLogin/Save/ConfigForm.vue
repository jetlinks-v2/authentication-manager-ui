<template>
  <div class="login-save">
    <a-tabs v-if="hasUserSyncTab" v-model:active-key="activeTab" class="login-save__tabs">
      <a-tab-pane key="sso">
        <template #tab>
          <span class="login-save__tab-label">
            <span>{{ $t('ThirdPartyLogin.tabSso') }}</span>
            <a-badge v-if="tabErrorCounts.sso" :count="tabErrorCounts.sso" size="small" />
          </span>
        </template>
      </a-tab-pane>
      <a-tab-pane key="userSync">
        <template #tab>
          <span class="login-save__tab-label">
            <span>{{ $t('ThirdPartyLogin.userSync') }}</span>
            <StatusTag v-if="draft.userSync.enabled" :bordered="false" status="success" :text="$t('ThirdPartyLogin.enabled')" />
            <a-badge v-if="tabErrorCounts.userSync" :count="tabErrorCounts.userSync" size="small" />
          </span>
        </template>
      </a-tab-pane>
      <template v-if="editing" #rightExtra>
        <div class="login-save__tab-meta">
          <span class="method-meta">{{ $t(`ThirdPartyLogin.${draft.method}`) }}</span>
          <StatusTag
            :bordered="false"
            :status="editing.enabled ? 'success' : 'disabled'"
            :text="$t(editing.enabled ? 'ThirdPartyLogin.enabled' : 'ThirdPartyLogin.disabled')"
          />
        </div>
      </template>
    </a-tabs>
    <a-form ref="formRef" :model="draft" layout="vertical" class="login-save__form" @validate="onValidate" @finish="saveDraft" @finish-failed="showErrors">
      <EqualHeightColumns v-show="activeTab === 'sso'" class="login-save__columns login-save__columns--sso" left-width="1.45fr" right-width="1fr" :collapsible="false">
        <template #left>
          <div class="login-save__scroll login-save__scroll--sso">
            <div class="sso-flow" data-steps="sso">
              <!-- 节点 1：身份提供方与基础信息 -->
              <section
                data-step="basic"
                data-section="basic"
                class="sso-node"
                :class="{
                  'is-open': activeSection === 'basic',
                  'is-ready': ssoNodeReady.basic && !counts.basic,
                  'is-error': counts.basic > 0,
                }"
              >
                <div class="sso-node__head" role="button" tabindex="0" @click="toggleSsoNode('basic')" @keydown.enter.prevent="toggleSsoNode('basic')">
                  <div class="sso-node__left">
                    <span class="sso-node__index">{{ counts.basic > 0 ? '!' : ssoNodeReady.basic ? '✓' : '1' }}</span>
                    <div class="sso-node__copy">
                      <div class="sso-node__title">
                        <span>{{ $t('ThirdPartyLogin.basic') }}</span>
                        <a-badge v-if="counts.basic" :count="counts.basic" size="small" />
                      </div>
                      <div class="sso-node__summary">{{ ssoNodeSummaries.basic }}</div>
                    </div>
                  </div>
                  <span class="sso-node__action">
                    {{ $t(activeSection === 'basic' ? 'ThirdPartyLogin.nodeCollapse' : 'ThirdPartyLogin.nodeEdit') }}
                  </span>
                </div>
                <div v-show="activeSection === 'basic'" class="sso-node__body">
                  <a-form-item :label="$t('ThirdPartyLogin.type')" name="method">
                    <div v-if="editing" class="method-locked">
                      <img :src="methodIcons[draft.method]" alt="" />
                      <span>{{ $t(`ThirdPartyLogin.${draft.method}`) }}</span>
                      <span class="form-help">{{ $t('ThirdPartyLogin.typeImmutable') }}</span>
                    </div>
                    <a-radio-group v-else v-model:value="draft.method" class="method-picker">
                      <a-radio-button v-for="method in loginMethods" :key="method" :value="method">
                        <span class="method-picker__label">
                          <img :src="methodIcons[method]" alt="" />
                          <span>{{ $t(`ThirdPartyLogin.${method}`) }}</span>
                        </span>
                      </a-radio-button>
                    </a-radio-group>
                  </a-form-item>
                  <div class="form-grid">
                    <a-form-item :label="$t('ThirdPartyLogin.icon')" name="logoUrl">
                      <div class="icon-control-row">
                        <div class="icon-preview">
                          <img :src="getFileReadUrl(draft.logoUrl) || methodIcons[draft.method]" alt="" />
                        </div>
                        <a-upload
                          accept="image/png,image/svg+xml"
                          :show-upload-list="false"
                          :before-upload="beforeIconUpload"
                          :custom-request="uploadIcon"
                          @change="handleIconChange"
                        >
                          <a-button :loading="iconUploading">{{ $t('ThirdPartyLogin.iconSelect') }}</a-button>
                        </a-upload>
                        <a-button v-if="draft.logoUrl" @click="draft.logoUrl = ''">
                          {{ $t('ThirdPartyLogin.iconDefault') }}
                        </a-button>
                      </div>
                      <div class="form-help">{{ $t('ThirdPartyLogin.iconHint') }}</div>
                    </a-form-item>
                    <a-form-item :label="$t('ThirdPartyLogin.channelName')" name="name" :rules="requiredRules">
                      <a-input v-model:value="draft.name" :placeholder="$t('ThirdPartyLogin.namePlaceholder')" :maxlength="64" />
                    </a-form-item>
                    <a-form-item class="callback-field" :label="$t('ThirdPartyLogin.callbackAddress')">
                      <a-input :value="callbackUrl" :placeholder="$t('ThirdPartyLogin.callbackPending')" readonly>
                        <template #addonAfter>
                          <a-button type="text" size="small" class="callback-copy-btn" :disabled="!callbackUrl" @click="copyCallbackUrl">
                            {{ $t('ThirdPartyLogin.copy') }}
                          </a-button>
                        </template>
                      </a-input>
                      <div class="form-help">
                        {{ $t(draft.method === 'oauth2' ? 'ThirdPartyLogin.oauth2CallbackHint' : 'ThirdPartyLogin.callbackHint') }}
                      </div>
                    </a-form-item>
                    <a-form-item class="login-entry-field" :label="$t('ThirdPartyLogin.showOnLogin')" name="showOnLogin">
                      <a-switch v-model:checked="draft.showOnLogin" :aria-label="$t('ThirdPartyLogin.showOnLogin')" />
                      <div class="form-help">{{ $t('ThirdPartyLogin.showOnLoginHint') }}</div>
                    </a-form-item>
                  </div>
                </div>
              </section>

              <!-- 节点 2：凭据与端点握手 -->
              <section
                data-step="credentials"
                data-section="credentials"
                class="sso-node"
                :class="{
                  'is-open': activeSection === 'credentials',
                  'is-ready': ssoNodeReady.credentials && !counts.credentials,
                  'is-error': counts.credentials > 0,
                }"
              >
                <div class="sso-node__head" role="button" tabindex="0" @click="toggleSsoNode('credentials')" @keydown.enter.prevent="toggleSsoNode('credentials')">
                  <div class="sso-node__left">
                    <span class="sso-node__index">{{ counts.credentials > 0 ? '!' : ssoNodeReady.credentials ? '✓' : '2' }}</span>
                    <div class="sso-node__copy">
                      <div class="sso-node__title">
                        <span>{{ $t('ThirdPartyLogin.credentials') }}</span>
                        <a-badge v-if="counts.credentials" :count="counts.credentials" size="small" />
                      </div>
                      <div class="sso-node__summary">{{ ssoNodeSummaries.credentials }}</div>
                    </div>
                  </div>
                  <span class="sso-node__action">
                    {{ $t(activeSection === 'credentials' ? 'ThirdPartyLogin.nodeCollapse' : 'ThirdPartyLogin.nodeEdit') }}
                  </span>
                </div>
                <div v-show="activeSection === 'credentials'" class="sso-node__body">
                  <ProviderPresets
                    v-if="showPresets"
                    :method="draft.method"
                    :preset-id="selectedPresetId"
                    :variables="presetVariables"
                    @select="handleSelectPreset"
                    @update-variable="handleUpdatePresetVariable"
                  />
                  <ProviderFields :draft="draft" />
                  <div v-if="draft.method === 'oauth2'" class="login-entry-switch">
                    <a-switch v-model:checked="draft.customCallbackParams" :aria-label="$t('ThirdPartyLogin.customCallbackParams')" />
                    <span>{{ $t('ThirdPartyLogin.customCallbackParams') }}</span>
                  </div>
                </div>
              </section>

              <!-- 节点 3：账号绑定规则 -->
              <section
                data-step="accountBinding"
                data-section="accountBinding"
                class="sso-node"
                :class="{
                  'is-open': activeSection === 'accountBinding',
                  'is-ready': ssoNodeReady.accountBinding && !counts.accountBinding,
                  'is-error': counts.accountBinding > 0,
                }"
              >
                <div class="sso-node__head" role="button" tabindex="0" @click="toggleSsoNode('accountBinding')" @keydown.enter.prevent="toggleSsoNode('accountBinding')">
                  <div class="sso-node__left">
                    <span class="sso-node__index">{{ counts.accountBinding > 0 ? '!' : ssoNodeReady.accountBinding ? '✓' : '3' }}</span>
                    <div class="sso-node__copy">
                      <div class="sso-node__title">
                        <span>{{ $t('ThirdPartyLogin.accountBinding') }}</span>
                        <a-badge v-if="counts.accountBinding" :count="counts.accountBinding" size="small" />
                      </div>
                      <div class="sso-node__summary">{{ ssoNodeSummaries.accountBinding }}</div>
                    </div>
                  </div>
                  <span class="sso-node__action">
                    {{ $t(activeSection === 'accountBinding' ? 'ThirdPartyLogin.nodeCollapse' : 'ThirdPartyLogin.nodeEdit') }}
                  </span>
                </div>
                <div v-show="activeSection === 'accountBinding'" class="sso-node__body">
                  <UserCreationFields :draft="draft" />
                </div>
              </section>

              <!-- 节点 4：默认权限分配 -->
              <section
                data-step="defaultPermissions"
                data-section="defaultPermissions"
                class="sso-node"
                :class="{
                  'is-open': activeSection === 'defaultPermissions',
                  'is-ready': ssoNodeReady.defaultPermissions && !counts.defaultPermissions,
                  'is-error': counts.defaultPermissions > 0,
                }"
              >
                <div class="sso-node__head" role="button" tabindex="0" @click="toggleSsoNode('defaultPermissions')" @keydown.enter.prevent="toggleSsoNode('defaultPermissions')">
                  <div class="sso-node__left">
                    <span class="sso-node__index">{{ counts.defaultPermissions > 0 ? '!' : ssoNodeReady.defaultPermissions ? '✓' : '4' }}</span>
                    <div class="sso-node__copy">
                      <div class="sso-node__title">
                        <span>{{ $t('ThirdPartyLogin.defaultPermissions') }}</span>
                        <a-badge v-if="counts.defaultPermissions" :count="counts.defaultPermissions" size="small" />
                      </div>
                      <div class="sso-node__summary">{{ ssoNodeSummaries.defaultPermissions }}</div>
                    </div>
                  </div>
                  <span class="sso-node__action">
                    {{ $t(activeSection === 'defaultPermissions' ? 'ThirdPartyLogin.nodeCollapse' : 'ThirdPartyLogin.nodeEdit') }}
                  </span>
                </div>
                <div v-show="activeSection === 'defaultPermissions'" class="sso-node__body">
                  <div v-if="!draft.autoCreateUser" class="form-help default-permissions-hint">{{ $t('ThirdPartyLogin.defaultPermissionsHint') }}</div>
                  <div class="form-grid">
                    <a-form-item :label="$t('ThirdPartyLogin.defaultRole')" name="roleIdList">
                      <form-item-role v-model:value="draft.roleIdList" :extra-props="{ multiple: true }" :show-add="false" />
                    </a-form-item>
                    <a-form-item :label="$t('ThirdPartyLogin.organization')" name="orgIdList">
                      <form-item-org v-model:value="draft.orgIdList" :extra-props="{ multiple: true }" :show-add="false" />
                    </a-form-item>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </template>
        <template #right>
          <aside class="sso-aside">
            <div class="sso-aside__tabs" role="tablist">
              <button
                type="button"
                role="tab"
                class="sso-aside__tab"
                :class="{ 'is-active': ssoAsideTab === 'preview' }"
                @click="ssoAsideTab = 'preview'"
              >
                {{ $t('ThirdPartyLogin.asidePreview') }}
              </button>
              <button
                type="button"
                role="tab"
                class="sso-aside__tab"
                :class="{ 'is-active': ssoAsideTab === 'guide' }"
                @click="ssoAsideTab = 'guide'"
              >
                {{ $t('ThirdPartyLogin.asideGuide') }}
              </button>
            </div>

            <div v-show="ssoAsideTab === 'preview'" class="sso-preview">
              <div class="sso-preview__card">
                <div class="sso-preview__badge-row">
                  <div class="sso-preview__badge">{{ $t('ThirdPartyLogin.previewBadge') }}</div>
                  <span class="sso-preview__sandbox">{{ $t('ThirdPartyLogin.testSandboxTag') }}</span>
                </div>
                <SsoLoginSandboxPreview
                  :show-on-login="draft.showOnLogin"
                  :methods="previewMethods"
                  @test="runSsoTestLogin"
                />
                <div v-if="!draft.showOnLogin" class="sso-preview__hidden">
                  <span>{{ $t('ThirdPartyLogin.previewHiddenHint') }}</span>
                </div>

                <div v-if="!editing?.id" class="sso-test-hint">
                  {{ $t('ThirdPartyLogin.testSaveFirst') }}
                </div>
                <template v-else>
                  <div v-if="hasUnsavedSsoChanges" class="sso-test-hint is-warn">
                    {{ $t('ThirdPartyLogin.testUnsavedHint') }}
                  </div>
                  <div class="sso-test-toolbar">
                    <a-button
                      size="small"
                      type="primary"
                      :loading="ssoTest.running"
                      @click="runSsoTestLogin()"
                    >
                      {{ $t('ThirdPartyLogin.testStart') }}
                    </a-button>
                    <a-button
                      size="small"
                      :disabled="ssoTest.running"
                      @click="runSsoTestLogin({ incognito: true })"
                    >
                      {{ $t('ThirdPartyLogin.testSwitchAccount') }}
                    </a-button>
                    <a-button
                      v-if="ssoTest.running && ssoTest.startUrl"
                      size="small"
                      type="link"
                      @click="copySsoTestAuthUrl"
                    >
                      {{ $t('ThirdPartyLogin.testCopyAuthUrl') }}
                    </a-button>
                  </div>
                </template>

                <div
                  v-if="editing?.id && (ssoTest.running || ssoTest.error || ssoTest.result)"
                  ref="ssoTestPanelRef"
                  class="sso-test-panel"
                  :class="{
                    'is-running': ssoTest.running,
                    'is-success': !ssoTest.running && ssoTest.result?.status === 'SUCCEEDED',
                    'is-error': !ssoTest.running && (Boolean(ssoTest.error) || ssoTest.result?.status === 'FAILED'),
                  }"
                >
                  <div class="sso-test-panel__head">
                    <div class="sso-test-panel__title">
                      <span class="sso-test-panel__status">
                        {{
                          ssoTest.running
                            ? $t('ThirdPartyLogin.testTraceTitle')
                            : ssoTest.result?.status === 'SUCCEEDED'
                              ? $t('ThirdPartyLogin.testSuccess')
                              : $t('ThirdPartyLogin.testFailed')
                        }}
                      </span>
                      <span v-if="ssoTest.result?.durationMs != null" class="sso-test-panel__meta">
                        {{ $t('ThirdPartyLogin.testDuration', { ms: ssoTest.result.durationMs }) }}
                      </span>
                    </div>
                    <div class="sso-test-panel__actions">
                      <a-button v-if="ssoTest.running" size="small" type="text" @click="cancelSsoTestLogin">
                        {{ $t('ThirdPartyLogin.testCancel') }}
                      </a-button>
                      <template v-else>
                        <a-button size="small" type="text" @click="runSsoTestLogin()">{{ $t('ThirdPartyLogin.testRetry') }}</a-button>
                        <a-button size="small" type="text" @click="clearSsoTestLogin">{{ $t('ThirdPartyLogin.testClear') }}</a-button>
                      </template>
                    </div>
                  </div>

                  <div v-if="ssoTest.running && ssoTest.incognito && ssoTest.startUrl" class="sso-test-panel__popup">
                    <span>{{ $t('ThirdPartyLogin.testIncognitoGuide') }}</span>
                    <div class="sso-test-panel__popup-actions">
                      <button type="button" class="sso-test-panel__link" @click="copySsoTestAuthUrl">{{ $t('ThirdPartyLogin.testCopyAuthUrl') }}</button>
                      <a :href="ssoTest.startUrl" target="_blank" rel="noopener noreferrer">{{ $t('ThirdPartyLogin.testOpenManual') }}</a>
                    </div>
                  </div>
                  <div v-else-if="ssoTest.running && ssoTest.popupBlocked && ssoTest.startUrl" class="sso-test-panel__popup">
                    <span>{{ $t('ThirdPartyLogin.testPopupBlocked') }}</span>
                    <a :href="ssoTest.startUrl" target="_blank" rel="noopener noreferrer">{{ $t('ThirdPartyLogin.testOpenManual') }}</a>
                  </div>

                  <ol class="sso-trace">
                    <li class="sso-trace__step" :class="`is-${ssoTraceStates.request}`">
                      <span class="sso-trace__dot">{{ ssoTraceStates.request === 'done' ? '✓' : ssoTraceStates.request === 'error' ? '!' : '1' }}</span>
                      <div class="sso-trace__body">
                        <div class="sso-trace__title">{{ $t('ThirdPartyLogin.testStepRequest') }}</div>
                        <template v-if="ssoTraceStates.request === 'error'">
                          <div v-if="ssoTestDisplayErrorCode" class="sso-trace__code">{{ ssoTestDisplayErrorCode }}</div>
                          <div class="sso-trace__desc is-error">{{ ssoTest.result?.errorMessage || ssoTest.error }}</div>
                          <div class="sso-trace__hint">{{ $t('ThirdPartyLogin.testHintRequest') }}</div>
                        </template>
                        <div v-else class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepRequestDesc') }}
                        </div>
                      </div>
                    </li>

                    <li class="sso-trace__step" :class="`is-${ssoTraceStates.callback}`">
                      <span class="sso-trace__dot">{{ ssoTraceStates.callback === 'done' ? '✓' : ssoTraceStates.callback === 'error' ? '!' : ssoTraceStates.callback === 'active' ? '…' : ssoTraceStates.callback === 'skipped' ? '—' : '2' }}</span>
                      <div class="sso-trace__body">
                        <div class="sso-trace__title">{{ $t('ThirdPartyLogin.testStepCallback') }}</div>
                        <template v-if="ssoTraceStates.callback === 'error'">
                          <div v-if="ssoTestDisplayErrorCode" class="sso-trace__code">{{ ssoTestDisplayErrorCode }}</div>
                          <div class="sso-trace__desc is-error">{{ ssoTest.result?.errorMessage || ssoTest.error }}</div>
                          <div class="sso-trace__hint">{{ $t('ThirdPartyLogin.testHintAuthenticate') }}</div>
                        </template>
                        <div v-else class="sso-trace__desc">
                          {{
                            ssoTraceStates.callback === 'active'
                              ? $t('ThirdPartyLogin.testStepCallbackWaiting', { url: ssoTest.callbackUrl || callbackUrl || '-' })
                              : ssoTraceStates.callback === 'done'
                                ? $t('ThirdPartyLogin.testStepCallbackDone')
                                : ssoTraceStates.callback === 'skipped'
                                  ? $t('ThirdPartyLogin.testStepSkipped')
                                  : ''
                          }}
                        </div>
                      </div>
                    </li>

                    <li class="sso-trace__step" :class="`is-${ssoTraceStates.identity}`">
                      <span class="sso-trace__dot">{{ ssoTraceStates.identity === 'done' ? '✓' : ssoTraceStates.identity === 'error' ? '!' : ssoTraceStates.identity === 'skipped' ? '—' : '3' }}</span>
                      <div class="sso-trace__body">
                        <div class="sso-trace__title">{{ $t('ThirdPartyLogin.testStepIdentity') }}</div>
                        <div v-if="ssoTraceStates.identity === 'pending'" class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepIdentityPending') }}
                        </div>
                        <div v-else-if="ssoTraceStates.identity === 'skipped'" class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepSkipped') }}
                        </div>
                        <template v-else-if="ssoTraceStates.identity === 'error'">
                          <div v-if="ssoTestDisplayErrorCode" class="sso-trace__code">{{ ssoTestDisplayErrorCode }}</div>
                          <div class="sso-trace__desc is-error">{{ ssoTest.result?.errorMessage }}</div>
                          <div class="sso-trace__hint">{{ $t('ThirdPartyLogin.testHintIdentity') }}</div>
                        </template>
                        <template v-else-if="ssoTest.result?.identity">
                          <dl class="sso-test-panel__facts">
                            <div v-if="ssoTest.result.identity.thirdPartyUserId">
                              <dt>{{ $t('ThirdPartyLogin.testIdentityId') }}</dt>
                              <dd>{{ ssoTest.result.identity.thirdPartyUserId }}</dd>
                            </div>
                            <div v-if="ssoTest.result.identity.name">
                              <dt>{{ $t('ThirdPartyLogin.testIdentityName') }}</dt>
                              <dd>{{ ssoTest.result.identity.name }}</dd>
                            </div>
                            <div v-if="ssoTest.result.identity.username">
                              <dt>{{ $t('ThirdPartyLogin.testIdentityUsername') }}</dt>
                              <dd>{{ ssoTest.result.identity.username }}</dd>
                            </div>
                            <div v-if="ssoTest.result.identity.email">
                              <dt>{{ $t('ThirdPartyLogin.testIdentityEmail') }}</dt>
                              <dd>{{ ssoTest.result.identity.email }}</dd>
                            </div>
                          </dl>
                          <div v-if="ssoTestClaims.length" class="sso-trace__claims">
                            <button
                              type="button"
                              class="sso-trace__claims-toggle"
                              @click="ssoTest.showClaims = !ssoTest.showClaims"
                            >
                              {{
                                ssoTest.showClaims
                                  ? $t('ThirdPartyLogin.testClaimsCollapse')
                                  : $t('ThirdPartyLogin.testClaimsToggle', { count: ssoTestClaims.length })
                              }}
                            </button>
                            <dl v-if="ssoTest.showClaims" class="sso-trace__claims-list">
                              <div v-for="[key, value] in ssoTestClaims" :key="key">
                                <dt>{{ key }}</dt>
                                <dd>{{ value }}</dd>
                              </div>
                            </dl>
                          </div>
                        </template>
                      </div>
                    </li>

                    <li class="sso-trace__step" :class="`is-${ssoTraceStates.landing}`">
                      <span class="sso-trace__dot">{{ ssoTraceStates.landing === 'done' ? '✓' : (ssoTraceStates.landing === 'warn' || ssoTraceStates.landing === 'error') ? '!' : ssoTraceStates.landing === 'skipped' ? '—' : '4' }}</span>
                      <div class="sso-trace__body">
                        <div class="sso-trace__title">{{ $t('ThirdPartyLogin.testStepLanding') }}</div>
                        <div v-if="ssoTraceStates.landing === 'pending'" class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepLandingPending') }}
                        </div>
                        <div v-else-if="ssoTraceStates.landing === 'skipped'" class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepSkipped') }}
                        </div>
                        <template v-else-if="ssoTraceStates.landing === 'error'">
                          <div v-if="ssoTestDisplayErrorCode" class="sso-trace__code">{{ ssoTestDisplayErrorCode }}</div>
                          <div class="sso-trace__desc is-error">{{ ssoTest.result?.errorMessage || ssoTest.error }}</div>
                        </template>
                        <div v-else-if="ssoTestBindingSummary" class="sso-trace__landing-main" :class="{ 'is-warn': ssoTraceStates.landing === 'warn' }">
                          {{ ssoTestBindingSummary }}
                        </div>
                      </div>
                    </li>

                    <li class="sso-trace__step" :class="`is-${ssoTraceStates.destination}`">
                      <span class="sso-trace__dot">{{ ssoTraceStates.destination === 'done' ? '✓' : ssoTraceStates.destination === 'warn' ? '!' : ssoTraceStates.destination === 'skipped' ? '—' : '5' }}</span>
                      <div class="sso-trace__body">
                        <div class="sso-trace__title">{{ $t('ThirdPartyLogin.testStepDestination') }}</div>
                        <div v-if="ssoTraceStates.destination === 'pending'" class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepDestinationPending') }}
                        </div>
                        <div v-else-if="ssoTraceStates.destination === 'skipped'" class="sso-trace__desc">
                          {{ $t('ThirdPartyLogin.testStepSkipped') }}
                        </div>
                        <div v-else-if="ssoTestDestination" class="sso-trace__dest" :class="{ 'is-warn': ssoTraceStates.destination === 'warn' }">
                          <div class="sso-trace__dest-target">{{ ssoTestDestination.target }}</div>
                          <div class="sso-trace__desc">{{ ssoTestDestination.hint }}</div>
                        </div>
                      </div>
                    </li>
                  </ol>
                </div>
              </div>

              <div class="sso-checklist">
                <div class="sso-checklist__title">{{ $t('ThirdPartyLogin.checklistTitle') }}</div>
                <button
                  v-for="item in ssoChecklistItems"
                  :key="item.value"
                  type="button"
                  class="sso-checklist__row"
                  @click="openSsoNode(item.value)"
                >
                  <span class="sso-checklist__label">{{ item.label }}</span>
                  <span
                    class="sso-checklist__state"
                    :class="`is-${item.state}`"
                  >
                    {{ item.stateText }}
                  </span>
                </button>
              </div>
            </div>

            <div v-show="ssoAsideTab === 'guide'" class="sso-aside__guide">
              <SsoGuideDoc
                :method="draft.method"
                :preset-id="selectedPresetId"
                :step="activeSection || 'basic'"
                :settings="helpSettings"
                :loading="helpLoading"
                :callback-url="callbackUrl"
                :callback-base-path="callbackBasePath"
                @apply-preset="handleSelectPreset"
                @copy-callback="copyCallbackUrl"
              />
            </div>
          </aside>
        </template>
      </EqualHeightColumns>
      <div v-if="hasUserSyncTab" v-show="activeTab === 'userSync'" class="login-save__sync-host">
        <UserSyncFields
          :key="draft.method"
          :sso="sso"
          :user-sync="draft.userSync"
          :saved="editing?.userSync"
          :app-id="editing?.id || ''"
          :show-go-sync="showGoSync"
          :form="formRef"
          :active-section="activeUserSyncSection"
          :section-errors="syncCounts"
          :test-connection="testConnection"
          :inspect-endpoint="inspectUserSyncEndpoint"
          @go-sync="emit('go-sync')"
          @step-change="scrollToUserSyncSection"
          @validation-error="showErrors"
        >
          <template #guide>
            <UserSyncGuideDoc
              :step="activeUserSyncSection"
              :settings="helpSettings"
              :loading="helpLoading"
            />
          </template>
        </UserSyncFields>
      </div>
    </a-form>
    <StickyActionBar class="login-save__actions">
      <div class="login-save__step-actions" />
      <div class="login-save__submit-actions">
        <a-button :disabled="saving" @click="emit('cancel')">{{ $t('ThirdPartyLogin.cancel') }}</a-button>
        <j-permission-button :has-permission="THIRD_PARTY_PERMISSION.save" type="primary" :disabled="iconUploading" :loading="saving" @click="submit">
          {{ $t('ThirdPartyLogin.save') }}
        </j-permission-button>
      </div>
    </StickyActionBar>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch, type PropType } from 'vue'
import { has } from 'lodash-es'
import type { FormInstance, UploadChangeParam, UploadProps } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { fileUpload, getFileReadUrl } from '@jetlinks-web-core/api/comm'
import { StatusTag } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import type { DocumentHelpSettings } from '@jetlinks-web-core/api/document'
import { getBusinessDocumentHelpSettings } from '@authentication-manager-ui/api/system/documentHelp'
import {
  deleteApplicationSsoTestLogin,
  getApplicationSsoTestLoginResult,
  startApplicationSsoTestLogin,
  type ApplicationSsoTestResultResponse,
} from '@authentication-manager-ui/api/system/thirdPartyLogin'
import { inspectUserSyncEndpoint, type UserSyncSsoCredentials, type testUserSyncConnection } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import SsoLoginSandboxPreview from '../components/SsoLoginSandboxPreview.vue'
import UserSyncFields from '../components/UserSyncFields.vue'
import UserSyncGuideDoc from '../components/UserSyncGuideDoc.vue'
import ProviderFields from '../components/ProviderFields.vue'
import ProviderPresets from '../components/ProviderPresets.vue'
import SsoGuideDoc from '../components/SsoGuideDoc.vue'
import UserCreationFields from '../components/UserCreationFields.vue'
import { copyText } from '../clipboard'
import { MAX_ICON_BYTES, THIRD_PARTY_PERMISSION } from '../constants'
import { methodIcons } from '../methodIcons'
import {
  createDraft, userSyncDraft, loginMethods, type LoginConfig,
  type LoginConfigDraft, type LoginMethod,
} from '../model'
import {
  applyPresetToDraft,
  createPresetVariables,
  CUSTOM_PRESET_ID,
  findPreset,
  inferPresetId,
  supportsPresets,
} from '../presets'
import {
  resolveConfigTab, sectionErrors, sectionsFor, supportsUserSync, tabErrors,
  userSyncSectionErrors, userSyncSectionsFor,
  type ConfigTab, type FieldError, type SsoSection, type UserSyncSection,
} from './sections'

defineOptions({ name: 'ThirdPartyLoginConfigForm' })

const { t } = useI18n()
const props = defineProps({
  method: { type: String as PropType<LoginMethod>, required: true },
  editing: { type: Object as PropType<LoginConfig>, default: undefined },
  initialTab: { type: String as PropType<ConfigTab>, default: 'sso' },
  canSyncUsers: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  testConnection: Function as PropType<typeof testUserSyncConnection>,
  callbackBasePath: { type: String, default: '' },
})
const emit = defineEmits<{
  (event: 'cancel'): void
  (event: 'save', value: LoginConfigDraft): void
  (event: 'go-sync'): void
}>()

const formRef = ref<FormInstance>()
const draft = reactive<LoginConfigDraft>({
  ...createDraft(props.method), ...props.editing, userSync: userSyncDraft(props.editing?.userSync),
})

function normalizeComparableField(key: keyof LoginConfigDraft, value: unknown): unknown {
  if (typeof value !== 'string') return value
  if (key === 'scope') return value.trim().replace(/\s+/g, ' ')
  if (key === 'secret' || key === 'defaultPasswd') return value
  return value.trim()
}

const hasUnsavedSsoChanges = computed(() => {
  const saved = props.editing
  if (!saved) return false
  const keys = [
    'name', 'logoUrl', 'showOnLogin', 'appId', 'appKey', 'clientId', 'secret',
    'authenticationMethod', 'discovery', 'issuer', 'authorizationUrl', 'tokenUrl',
    'jwksUrl', 'fetchUserInfo', 'userInfoUrl', 'scope', 'customCallbackParams',
    'userIdField', 'autoCreateUser', 'usernamePrefix', 'defaultPasswd',
  ] as const satisfies readonly (keyof LoginConfigDraft)[]
  if (keys.some(key => normalizeComparableField(key, draft[key]) !== normalizeComparableField(key, saved[key]))) return true
  if (draft.roleIdList.length !== saved.roleIdList.length
    || draft.roleIdList.some((id, index) => id !== saved.roleIdList[index])) return true
  if (draft.orgIdList.length !== saved.orgIdList.length
    || draft.orgIdList.some((id, index) => id !== saved.orgIdList[index])) return true
  return false
})

watch(() => props.editing, (next, prev) => {
  if (!next || next === prev) return
  draft.hasSecretRef = next.hasSecretRef
  if (next.hasSecretRef && !next.secret) draft.secret = ''
  draft.userSync.hasSecret = Boolean(next.userSync?.hasSecret)
  delete draft.userSync.clientSecret
})
const hasUserSyncTab = computed(() => supportsUserSync(draft.method))
const activeTab = ref<ConfigTab>(resolveConfigTab(props.initialTab, draft.method))
const showGoSync = computed(() => props.canSyncUsers && Boolean(props.editing?.id && props.editing?.userSync?.enabled && props.editing?.userSync?.usersUrl?.trim()))
const sso = computed<UserSyncSsoCredentials>(() => {
  const { method, authenticationMethod, discovery, issuer, tokenUrl, clientId, secret, hasSecretRef } = draft
  return {
    method, authenticationMethod, discovery, issuer: issuer.trim(), tokenUrl: tokenUrl.trim(), clientId: clientId.trim(),
    ...(secret.trim() && secret !== props.editing?.secret ? { clientSecret: secret } : {}),
    hasSecret: !!secret.trim() || (method === 'oidc' && !secret && hasSecretRef),
  }
})
const iconUploading = ref(false)
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const callbackUrl = computed(() => props.editing?.id && props.callbackBasePath
  ? `${props.callbackBasePath}/application/sso/${props.editing.id}/notify`
  : '')
const activeSection = ref<SsoSection | ''>('basic')
const ssoAsideTab = ref<'preview' | 'guide'>('preview')
const activeUserSyncSection = ref<UserSyncSection>('connection')
const showPresets = computed(() => supportsPresets(draft.method))
const initialPresetId = (() => {
  if (!props.editing) return CUSTOM_PRESET_ID
  const inferred = inferPresetId(draft)
  const preset = findPreset(draft.method, inferred)
  return preset?.variables?.length ? CUSTOM_PRESET_ID : inferred
})()
const selectedPresetId = ref(initialPresetId)
const presetVariables = ref<Record<string, string>>(
  createPresetVariables(findPreset(draft.method, selectedPresetId.value)),
)
const helpSettings = ref<DocumentHelpSettings>({})
const helpLoading = ref(false)
let helpAbort: AbortController | undefined

onMounted(async () => {
  helpLoading.value = true
  helpAbort = typeof AbortController !== 'undefined' ? new AbortController() : undefined
  try {
    const response = await getBusinessDocumentHelpSettings(helpAbort?.signal)
    if (response?.success !== false && response?.result) {
      helpSettings.value = response.result
    }
  } catch {
    // 文档加载失败时保持空态，不阻断主表单配置。
  } finally {
    helpLoading.value = false
  }
})

onBeforeUnmount(() => {
  helpAbort?.abort()
  const appId = props.editing?.id
  const testId = ssoTest.running ? ssoTest.testId : ''
  const popup = ssoTestPopup
  stopSsoTestPolling()
  try { popup?.close() } catch { /* ignore */ }
  if (appId && testId) {
    void deleteApplicationSsoTestLogin(appId, testId).catch(() => undefined)
  }
})

const previewMethods = computed(() => ([{
  key: 'preview-sso',
  label: draft.name.trim() || t(`ThirdPartyLogin.${draft.method}`),
  image: getFileReadUrl(draft.logoUrl) || methodIcons[draft.method] || '',
}]))

const ssoTestPanelRef = ref<HTMLElement>()
const ssoTest = reactive<{
  running: boolean
  testId: string
  startUrl: string
  callbackUrl: string
  expiresAt: number
  popupBlocked: boolean
  incognito: boolean
  showClaims: boolean
  error: string
  result: ApplicationSsoTestResultResponse | null
}>({
  running: false,
  testId: '',
  startUrl: '',
  callbackUrl: '',
  expiresAt: 0,
  popupBlocked: false,
  incognito: false,
  showClaims: false,
  error: '',
  result: null,
})

const ssoTestClaims = computed(() =>
  Object.entries(ssoTest.result?.identity?.attributes || {}),
)

// 仅展示协议错误码（如 invalid_client / access_denied）或 HTTP 状态码，不把内部 i18n key（error.*）裸露到界面。
const ssoTestDisplayErrorCode = computed(() => {
  const code = ssoTest.result?.errorCode?.trim()
  if (!code || code.startsWith('error.')) return ''
  if (code.startsWith('http_')) return `HTTP ${code.slice(5)}`
  return code
})

const ssoTraceStates = computed(() => {
  if (ssoTest.running) {
    return { request: 'done', callback: 'active', identity: 'pending', landing: 'pending', destination: 'pending' } as const
  }
  if (ssoTest.error && !ssoTest.result) {
    return {
      request: ssoTest.testId ? 'done' : 'error',
      callback: ssoTest.testId ? 'error' : 'skipped',
      identity: 'skipped',
      landing: 'skipped',
      destination: 'skipped',
    } as const
  }
  const result = ssoTest.result
  if (!result) {
    return { request: 'pending', callback: 'pending', identity: 'pending', landing: 'pending', destination: 'pending' } as const
  }
  if (result.status === 'FAILED') {
    const stage = result.failedStage || 'AUTHENTICATE'
    if (stage === 'REQUEST') {
      return { request: 'error', callback: 'skipped', identity: 'skipped', landing: 'skipped', destination: 'skipped' } as const
    }
    if (stage === 'AUTHENTICATE') {
      return { request: 'done', callback: 'error', identity: 'skipped', landing: 'skipped', destination: 'skipped' } as const
    }
    if (stage === 'IDENTITY') {
      return { request: 'done', callback: 'done', identity: 'error', landing: 'skipped', destination: 'skipped' } as const
    }
    return { request: 'done', callback: 'done', identity: 'done', landing: 'error', destination: 'skipped' } as const
  }
  const bindingStatus = result.bindingPreview?.status
  const blocked = bindingStatus === 'USER_DISABLED'
    || bindingStatus === 'USER_MISSING'
    || bindingStatus === 'USERNAME_CONFLICT'
    || bindingStatus === 'CONFLICT'
  return {
    request: 'done',
    callback: 'done',
    identity: 'done',
    landing: blocked ? 'warn' : 'done',
    destination: blocked ? 'warn' : 'done',
  } as const
})

const ssoTestDestination = computed(() => {
  switch (ssoTest.result?.bindingPreview?.status) {
    case 'BOUND':
      return { target: t('ThirdPartyLogin.testDestWorkspace'), hint: t('ThirdPartyLogin.testLandingHintBound') }
    case 'AUTO_CREATE':
      return { target: t('ThirdPartyLogin.testDestWorkspace'), hint: t('ThirdPartyLogin.testLandingHintAutoCreate') }
    case 'MANUAL_BIND':
      return { target: t('ThirdPartyLogin.testDestBindPage'), hint: t('ThirdPartyLogin.testLandingHintManualBind') }
    case 'USER_DISABLED':
    case 'USER_MISSING':
    case 'USERNAME_CONFLICT':
    case 'CONFLICT':
      return { target: t('ThirdPartyLogin.testDestBlocked'), hint: t('ThirdPartyLogin.testLandingHintBlocked') }
    default:
      return null
  }
})

let ssoTestTimer: ReturnType<typeof setInterval> | undefined
let ssoTestChannel: BroadcastChannel | undefined
let ssoTestMessageHandler: ((event: MessageEvent) => void) | undefined
let ssoTestPopup: Window | null = null
let ssoTestPollingInFlight = false
let ssoTestPopupClosedChecked = false
let ssoTestRunId = 0

function errorMessageOf(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message || fallback
  }
  return fallback
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.href : 'http://localhost')
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function resolveAllowedOrigins(startUrl: string, callback: string) {
  const origins = new Set<string>()
  if (typeof window !== 'undefined' && window.location?.origin) {
    origins.add(window.location.origin)
  }
  for (const candidate of [startUrl, callback]) {
    if (!candidate) continue
    try {
      origins.add(new URL(candidate, typeof window !== 'undefined' ? window.location.href : undefined).origin)
    } catch { /* ignore invalid URL */ }
  }
  return origins
}

const ssoTestBindingSummary = computed(() => {
  const preview = ssoTest.result?.bindingPreview
  if (!preview) return ''
  switch (preview.status) {
    case 'BOUND':
      return t('ThirdPartyLogin.testBindingBound', { username: preview.matchedUsername || preview.matchedName || preview.matchedUserId || '' })
    case 'AUTO_CREATE':
      return t('ThirdPartyLogin.testBindingAutoCreate', {
        username: preview.predictedUsername || '',
        roles: preview.roleCount ?? 0,
        orgs: preview.orgCount ?? 0,
      })
    case 'MANUAL_BIND':
      return t('ThirdPartyLogin.testBindingManualBind')
    case 'USER_DISABLED':
      return t('ThirdPartyLogin.testBindingUserDisabled', { username: preview.matchedUsername || preview.matchedName || '' })
    case 'USER_MISSING':
      return t('ThirdPartyLogin.testBindingUserMissing')
    case 'USERNAME_CONFLICT':
      return t('ThirdPartyLogin.testBindingUsernameConflict', { username: preview.predictedUsername || '' })
    case 'CONFLICT':
      return t('ThirdPartyLogin.testBindingConflict')
    default:
      return ''
  }
})

function stopSsoTestPolling() {
  ssoTestRunId++
  ssoTestPollingInFlight = false
  ssoTestPopupClosedChecked = false
  if (ssoTestTimer) {
    clearInterval(ssoTestTimer)
    ssoTestTimer = undefined
  }
  if (ssoTestChannel) {
    ssoTestChannel.close()
    ssoTestChannel = undefined
  }
  if (ssoTestMessageHandler && typeof window !== 'undefined') {
    window.removeEventListener('message', ssoTestMessageHandler)
    ssoTestMessageHandler = undefined
  }
  ssoTestPopup = null
}

async function pollSsoTestResult(appId: string, testId: string) {
  if (!ssoTest.running || ssoTest.testId !== testId || ssoTestPollingInFlight) return
  if (ssoTest.expiresAt && Date.now() > ssoTest.expiresAt) {
    stopSsoTestPolling()
    ssoTest.running = false
    ssoTest.error = t('ThirdPartyLogin.testExpired')
    return
  }
  ssoTestPollingInFlight = true
  try {
    const response = await getApplicationSsoTestLoginResult(appId, testId)
    if (response?.success === false) {
      throw new Error(response.message || t('ThirdPartyLogin.testExpired'))
    }
    const data = response?.result
    if (!data || !ssoTest.running || ssoTest.testId !== testId) return
    if (data.status !== 'PENDING') {
      const popup = ssoTestPopup
      stopSsoTestPolling()
      ssoTest.running = false
      ssoTest.popupBlocked = false
      ssoTest.result = data
      try { popup?.close() } catch { /* ignore */ }
      nextTick(() => {
        ssoTestPanelRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
      })
      return
    }
    if (ssoTestPopup?.closed) {
      if (ssoTestPopupClosedChecked) {
        stopSsoTestPolling()
        ssoTest.running = false
        ssoTest.error = t('ThirdPartyLogin.testPopupClosed')
      } else {
        ssoTestPopupClosedChecked = true
      }
    }
  } catch (error: unknown) {
    if (!ssoTest.running || ssoTest.testId !== testId) return
    stopSsoTestPolling()
    ssoTest.running = false
    ssoTest.error = errorMessageOf(error, t('ThirdPartyLogin.testExpired'))
  } finally {
    ssoTestPollingInFlight = false
  }
}

async function copySsoTestAuthUrl() {
  if (!ssoTest.startUrl) return
  try {
    await copyText(ssoTest.startUrl)
    onlyMessage(t('ThirdPartyLogin.testCopyAuthUrlSuccess'))
  } catch {
    onlyMessage(t('ThirdPartyLogin.copyFailed'), 'error')
  }
}

async function runSsoTestLogin(options?: { incognito?: boolean }) {
  const appId = props.editing?.id
  if (!appId) {
    onlyMessage(t('ThirdPartyLogin.testSaveFirst'), 'warning')
    return
  }
  if (ssoTest.running) return
  const incognito = Boolean(options?.incognito)
  stopSsoTestPolling()
  const runId = ssoTestRunId
  ssoTest.running = true
  ssoTest.testId = ''
  ssoTest.startUrl = ''
  ssoTest.callbackUrl = ''
  ssoTest.expiresAt = 0
  ssoTest.popupBlocked = false
  ssoTest.incognito = incognito
  ssoTest.showClaims = false
  ssoTest.error = ''
  ssoTest.result = null

  try {
    const response = await startApplicationSsoTestLogin(appId, { forceLogin: true })
    if (runId !== ssoTestRunId) return
    if (response?.success === false) {
      throw new Error(response.message || t('ThirdPartyLogin.testStartFailed'))
    }
    const started = response?.result
    if (!started?.testId || !started?.startUrl || !isSafeHttpUrl(started.startUrl)) {
      throw new Error(t('ThirdPartyLogin.testStartFailed'))
    }
    ssoTest.testId = started.testId
    ssoTest.startUrl = started.startUrl
    ssoTest.callbackUrl = started.callbackUrl || ''
    ssoTest.expiresAt = started.expiresAt || Date.now() + 120_000

    const allowedOrigins = resolveAllowedOrigins(started.startUrl, started.callbackUrl || callbackUrl.value)
    const onCompleteSignal = (payload: unknown) => {
      if (payload && typeof payload === 'object'
        && (payload as { type?: string }).type === 'jetlinks:sso-test-complete'
        && (payload as { testId?: string }).testId === started.testId) {
        void pollSsoTestResult(appId, started.testId)
      }
    }

    if (typeof BroadcastChannel !== 'undefined') {
      ssoTestChannel = new BroadcastChannel('jetlinks:sso-test')
      ssoTestChannel.onmessage = (event) => onCompleteSignal(event.data)
    }
    if (typeof window !== 'undefined') {
      ssoTestMessageHandler = (event: MessageEvent) => {
        if (!allowedOrigins.has(event.origin) || (ssoTestPopup && event.source !== ssoTestPopup)) return
        onCompleteSignal(event.data)
      }
      window.addEventListener('message', ssoTestMessageHandler)
      if (incognito) {
        try {
          await copyText(started.startUrl)
          onlyMessage(t('ThirdPartyLogin.testCopyAuthUrlSuccess'))
        } catch { /* ignore clipboard denial */ }
      } else if (typeof window.open === 'function') {
        const width = 560
        const height = 680
        const left = Math.max(0, Math.round((window.screen?.width || 1280) / 2 - width / 2))
        const top = Math.max(0, Math.round((window.screen?.height || 800) / 2 - height / 2))
        ssoTestPopup = window.open(
          started.startUrl,
          'jetlinks-sso-test',
          `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
        )
        ssoTest.popupBlocked = !ssoTestPopup
      }
    }
    ssoTestTimer = setInterval(() => {
      void pollSsoTestResult(appId, started.testId)
    }, 1200)
  } catch (error: unknown) {
    if (runId !== ssoTestRunId) return
    stopSsoTestPolling()
    ssoTest.running = false
    ssoTest.error = errorMessageOf(error, t('ThirdPartyLogin.testStartFailed'))
  }
}

async function cancelSsoTestLogin() {
  const appId = props.editing?.id
  const testId = ssoTest.testId
  const popup = ssoTestPopup
  stopSsoTestPolling()
  ssoTest.running = false
  ssoTest.popupBlocked = false
  try { popup?.close() } catch { /* ignore */ }
  if (appId && testId) {
    try { await deleteApplicationSsoTestLogin(appId, testId) } catch { /* ignore */ }
  }
}

function clearSsoTestLogin() {
  stopSsoTestPolling()
  ssoTest.running = false
  ssoTest.testId = ''
  ssoTest.startUrl = ''
  ssoTest.callbackUrl = ''
  ssoTest.popupBlocked = false
  ssoTest.incognito = false
  ssoTest.showClaims = false
  ssoTest.error = ''
  ssoTest.result = null
}
const sections = computed(() => sectionsFor(draft.method))
const syncSections = computed(() => userSyncSectionsFor(draft.userSync.enabled))
const invalidFields = ref<FieldError[]>([])
const counts = computed(() => sectionErrors(invalidFields.value))
const syncCounts = computed(() => userSyncSectionErrors(invalidFields.value))
const tabErrorCounts = computed(() => tabErrors(counts.value))
const ssoNodeReady = computed<Record<SsoSection, boolean>>(() => {
  const basic = Boolean(draft.name.trim())
  const id = draft.method === 'wechat'
    ? draft.appId.trim()
    : draft.method === 'dingtalk'
      ? draft.appKey.trim()
      : draft.clientId.trim()
  const needsSecret = draft.method !== 'oidc' || draft.authenticationMethod !== 'none'
  const hasSecret = !needsSecret || Boolean(draft.secret.trim()) || draft.hasSecretRef
  const hasEndpoints = draft.method === 'oidc'
    ? (draft.discovery
      ? Boolean(draft.issuer.trim() && draft.scope.trim())
      : Boolean(
        draft.issuer.trim()
        && draft.authorizationUrl.trim()
        && draft.tokenUrl.trim()
        && draft.jwksUrl.trim()
        && (!draft.fetchUserInfo || draft.userInfoUrl.trim())
        && draft.scope.trim(),
      ))
    : draft.method === 'oauth2'
      ? Boolean(draft.authorizationUrl.trim() && draft.tokenUrl.trim() && draft.userInfoUrl.trim() && draft.userIdField.trim())
      : true
  const credentials = Boolean(id && hasSecret && hasEndpoints)
  const accountBinding = !draft.autoCreateUser || Boolean(draft.defaultPasswd.trim())
  const defaultPermissions = !draft.autoCreateUser || draft.roleIdList.length > 0
  return { basic, credentials, accountBinding, defaultPermissions }
})
const ssoNodeSummaries = computed<Record<SsoSection, string>>(() => {
  const methodLabel = t(`ThirdPartyLogin.${draft.method}`)
  const nameLabel = draft.name.trim() || t('ThirdPartyLogin.summaryUnnamed')
  const entryLabel = t(draft.showOnLogin ? 'ThirdPartyLogin.summaryVisible' : 'ThirdPartyLogin.summaryHidden')
  const basic = `${methodLabel} · ${nameLabel} · ${entryLabel}`

  const id = draft.method === 'wechat'
    ? draft.appId.trim()
    : draft.method === 'dingtalk'
      ? draft.appKey.trim()
      : draft.clientId.trim()
  const secretLabel = draft.method === 'oidc' && draft.authenticationMethod === 'none'
    ? t('ThirdPartyLogin.summaryNoSecret')
    : (draft.secret.trim() || draft.hasSecretRef)
      ? t('ThirdPartyLogin.summarySecretReady')
      : t('ThirdPartyLogin.summarySecretEmpty')
  const extraParts = [id || t('ThirdPartyLogin.statusPending'), secretLabel]
  if (draft.method === 'oidc' && draft.discovery) extraParts.push(t('ThirdPartyLogin.summaryDiscovery'))
  const credentials = extraParts.join(' · ')

  const accountBinding = draft.autoCreateUser
    ? (draft.usernamePrefix.trim()
      ? t('ThirdPartyLogin.summaryAutoCreatePrefix', { prefix: draft.usernamePrefix.trim() })
      : t('ThirdPartyLogin.summaryAutoCreate'))
    : t('ThirdPartyLogin.summaryManualBind')

  const defaultPermissions = (draft.roleIdList.length || draft.orgIdList.length)
    ? t('ThirdPartyLogin.summaryPermissions', { roles: draft.roleIdList.length, orgs: draft.orgIdList.length })
    : t('ThirdPartyLogin.summaryPermissionsEmpty')

  return { basic, credentials, accountBinding, defaultPermissions }
})
const ssoChecklistItems = computed(() => sections.value.map(value => {
  const errors = counts.value[value] || 0
  const ready = ssoNodeReady.value[value]
  const state = errors > 0 ? 'error' : ready ? 'ready' : 'pending'
  const stateText = errors > 0
    ? t('ThirdPartyLogin.statusError', { count: errors })
    : ready
      ? t('ThirdPartyLogin.statusReady')
      : t('ThirdPartyLogin.statusPending')
  return { value, label: t(`ThirdPartyLogin.${value}`), state, stateText }
}))
function toggleSsoNode(section: SsoSection) {
  activeSection.value = activeSection.value === section ? '' : section
}

function openSsoNode(section: SsoSection) {
  activeSection.value = section
}

function scrollToSection(section: SsoSection) {
  activeSection.value = section
}

function handleSelectPreset(presetId: string) {
  selectedPresetId.value = presetId
  const preset = findPreset(draft.method, presetId)
  if (!preset) {
    presetVariables.value = {}
    return
  }
  const variables = createPresetVariables(preset)
  presetVariables.value = variables
  applyPresetToDraft(draft, preset, variables)
  formRef.value?.clearValidate(['issuer', 'authorizationUrl', 'tokenUrl', 'jwksUrl', 'userInfoUrl', 'scope', 'userIdField'])
}

function handleUpdatePresetVariable(key: string, value: string) {
  presetVariables.value = { ...presetVariables.value, [key]: value }
  const preset = findPreset(draft.method, selectedPresetId.value)
  if (!preset) return
  applyPresetToDraft(draft, preset, presetVariables.value)
  formRef.value?.clearValidate(['issuer', 'authorizationUrl', 'tokenUrl', 'userInfoUrl'])
}

function scrollToUserSyncSection(section: UserSyncSection) {
  if (!draft.userSync.enabled && section !== 'connection') return
  activeUserSyncSection.value = section
}

function onValidate(name: string | number | (string | number)[], valid: boolean) {
  if (valid) invalidFields.value = invalidFields.value.filter(field => String(field.name) !== String(name))
}

watch(() => draft.userSync.enabled, enabled => {
  if (!enabled) {
    delete draft.userSync.clientSecret
    activeUserSyncSection.value = 'connection'
  }
})

watch(() => draft.method, method => {
  if (props.editing) return
  Object.assign(draft, createDraft(method), { name: draft.name })
  selectedPresetId.value = CUSTOM_PRESET_ID
  presetVariables.value = {}
  invalidFields.value = []
  activeSection.value = 'basic'
  if (!supportsUserSync(method)) activeTab.value = 'sso'
  formRef.value?.clearValidate()
})

watch(() => props.initialTab, tab => {
  activeTab.value = resolveConfigTab(tab, draft.method)
})

watch(() => [draft.autoCreateUser, draft.userSync.enabled, draft.userSync.fetchGroups, draft.userSync.fetchRoles, draft.userSync.authType,
  draft.discovery, draft.fetchUserInfo, draft.authenticationMethod], () => {
  if (!draft.autoCreateUser) {
    formRef.value?.clearValidate(['roleIdList'])
    onValidate('roleIdList', true)
  }
  if (!invalidFields.value.length) return
  const fields = formRef.value?.getFieldsValue()
  invalidFields.value = invalidFields.value.filter(({ name }) => has(fields, name))
}, { flush: 'post' })

function beforeIconUpload(file: File) {
  if (!['image/png', 'image/svg+xml'].includes(file.type)) {
    onlyMessage(t('ThirdPartyLogin.iconInvalid'), 'error')
    return false
  }
  if (file.size > MAX_ICON_BYTES) {
    onlyMessage(t('ThirdPartyLogin.iconTooLarge'), 'error')
    return false
  }
  return true
}

const uploadIcon: NonNullable<UploadProps['customRequest']> = async (options) => {
  const formData = new FormData()
  formData.append('file', options.file as File)
  try {
    const response = await fileUpload(formData)
    options.onSuccess?.(response)
  } catch (error) {
    options.onError?.(error as Error)
  }
}

function handleIconChange(info: UploadChangeParam) {
  iconUploading.value = info.file.status === 'uploading'
  if (info.file.status === 'done') {
    draft.logoUrl = info.file.response?.result?.accessUrl || ''
    iconUploading.value = false
  }
  if (info.file.status === 'error') {
    iconUploading.value = false
    onlyMessage(t('ThirdPartyLogin.iconUploadFailed'), 'error')
  }
}

async function copyCallbackUrl() {
  if (!callbackUrl.value) return
  try {
    await copyText(callbackUrl.value)
    onlyMessage(t('ThirdPartyLogin.copySuccess'))
  } catch {
    onlyMessage(t('ThirdPartyLogin.copyFailed'), 'error')
  }
}

async function submit() {
  if (!formRef.value || props.saving || iconUploading.value) return
  try {
    await formRef.value.validate()
  } catch (error) {
    return showErrors(error as { errorFields: FieldError[]; outOfDate: boolean })
  }
  saveDraft()
}

async function showErrors({ errorFields, outOfDate }: { errorFields: FieldError[]; outOfDate: boolean }) {
  if (!errorFields || outOfDate) return
  invalidFields.value = errorFields
  const firstSso = sections.value.find(section => counts.value[section])
  const hasUserSyncError = counts.value.userSync > 0 && hasUserSyncTab.value
  if (activeTab.value === 'userSync' && !hasUserSyncError && firstSso) {
    activeTab.value = 'sso'
  } else if (activeTab.value === 'sso' && !firstSso && hasUserSyncError) {
    activeTab.value = 'userSync'
  }
  await nextTick()
  if (activeTab.value === 'sso' && firstSso) {
    scrollToSection(firstSso)
  } else if (activeTab.value === 'userSync') {
    const firstSync = syncSections.value.find(section => syncCounts.value[section])
    if (firstSync) scrollToUserSyncSection(firstSync)
  }
}

function saveDraft() {
  if (props.saving || iconUploading.value) return
  invalidFields.value = []
  emit('save', { ...draft })
}
</script>

<style scoped lang="less">
.login-save {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  height: 100%;
}

.login-save__tab-meta {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.login-save__tabs {
  flex: none;
  margin-bottom: var(--space-3);

  :deep(.ant-tabs-nav) { margin-bottom: 0; }
}

.login-save__tab-label {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.login-save__form {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
}

.login-save__columns { flex: 1 1 0; min-height: 0; }
.login-save__actions {
  justify-content: space-between;
  gap: var(--space-3);
}

.login-save__step-actions,
.login-save__submit-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.login-save__sync-host {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 0;
}

.login-save__scroll--sso {
  padding: var(--space-3) var(--space-4) var(--space-5) 0;
}

.sso-flow {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.sso-node {
  flex-shrink: 0;
  border: 1px solid var(--shell-border, var(--line));
  border-radius: var(--shell-radius-content, 24px);
  background: var(--shell-surface-solid, var(--bg));
  overflow: hidden;
  transition: border-color 0.15s ease;

  &.is-open {
    border-color: var(--ink-1);
  }

  &.is-error {
    border-color: var(--danger);
  }
}

.sso-node__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 13px 16px;
  cursor: pointer;

  &:hover {
    background: var(--bg-hover);
  }
}

.sso-node__left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.sso-node__index {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--shell-control-bg);
  color: var(--ink-1);
  font-size: var(--fs-12);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.sso-node.is-ready .sso-node__index {
  background: var(--ok-bg, #ecfdf3);
  color: var(--success, #067647);
}

.sso-node.is-error .sso-node__index {
  background: var(--err-bg, #fef2f2);
  color: var(--danger, #b91c1c);
}

.sso-node__copy {
  min-width: 0;
}

.sso-node__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.sso-node__summary {
  margin-top: 2px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sso-node__action {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--shell-control-bg);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
}

.sso-node.is-open .sso-node__action {
  background: var(--ink-1);
  color: var(--bg);
}

.sso-node__body {
  padding: 16px;
  border-top: 1px solid var(--line);
  background: var(--bg-2, var(--bg));
}

.sso-aside {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  height: 100%;
  min-height: 0;
  padding: var(--space-3) 0 var(--space-4) var(--space-4);
  border-left: 1px solid var(--line);
  overflow: auto;
}

.sso-aside__tabs {
  flex-shrink: 0;
  display: inline-flex;
  align-self: flex-start;
  padding: 3px;
  border-radius: 999px;
  background: var(--shell-control-bg);
  gap: 2px;
}

.sso-aside__tab {
  border: 0;
  background: transparent;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
  padding: 5px 12px;
  border-radius: 999px;
  cursor: pointer;

  &.is-active {
    background: var(--bg);
    color: var(--ink-1);
    font-weight: 600;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.06);
  }
}

.sso-preview {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.sso-preview__card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.sso-preview__badge-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.sso-preview__badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--success, #12b76a);
  }
}

.sso-preview__sandbox {
  color: var(--text-color-secondary);
  font-size: 11px;
}

.sso-preview__hidden {
  padding: 10px 12px;
  border-radius: var(--shell-radius-inner, 12px);
  border: 1px dashed var(--line);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.sso-test-hint {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;

  &.is-warn {
    color: var(--warning);
  }
}

.sso-test-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.sso-test-panel__popup-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sso-test-panel__link {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--action-blue, #2563eb);
  font-size: inherit;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.sso-trace__code {
  display: inline-block;
  align-self: flex-start;
  padding: 1px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--danger, #b91c1c) 10%, var(--bg));
  color: var(--danger, #b91c1c);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}

.sso-trace__hint {
  color: var(--text-color-secondary);
  font-size: 11px;
  line-height: 1.5;
}

.sso-test-panel {
  padding: 12px;
  border-radius: var(--shell-radius-popover, 16px);
  border: 1px solid var(--shell-border, var(--line));
  background: var(--bg-2, #f7f7f7);
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: var(--fs-12);

  &.is-success {
    border-color: color-mix(in srgb, var(--success, #12b76a) 35%, var(--line));
  }

  &.is-error {
    border-color: color-mix(in srgb, var(--danger, #b91c1c) 35%, var(--line));
  }
}

.sso-test-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.sso-test-panel__title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.sso-test-panel__status {
  color: var(--text-color);
  font-weight: 600;
}

.sso-test-panel__meta {
  color: var(--text-color-secondary);
  font-size: 11px;
}

.sso-test-panel__actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.sso-test-panel__popup {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--text-color-secondary);

  a {
    color: var(--action-blue, #2563eb);
    font-weight: 500;
  }
}

.sso-test-panel__message {
  color: var(--danger, #b91c1c);
  line-height: 1.5;
  word-break: break-word;
}

.sso-test-panel__facts {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;

  > div {
    min-width: 0;
  }

  dt {
    color: var(--text-color-secondary);
    font-size: 11px;
    margin: 0;
  }

  dd {
    margin: 2px 0 0;
    color: var(--text-color);
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.sso-test-panel__binding {
  padding-top: 6px;
  border-top: 1px solid var(--line);
  color: var(--text-color);
  line-height: 1.5;
}

.sso-trace {
  list-style: none;
  margin: 0;
  padding: 4px 0 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sso-trace__step {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.sso-trace__dot {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--text-color-secondary);
  margin-top: 1px;

  .sso-trace__step.is-done & {
    border-color: var(--success, #12b76a);
    background: color-mix(in srgb, var(--success, #12b76a) 12%, var(--bg));
    color: var(--success, #067647);
  }

  .sso-trace__step.is-active & {
    border-color: var(--ink-1);
    background: var(--ink-1);
    color: var(--bg);
  }

  .sso-trace__step.is-error & {
    border-color: var(--danger, #b91c1c);
    background: color-mix(in srgb, var(--danger, #b91c1c) 12%, var(--bg));
    color: var(--danger, #b91c1c);
  }

  .sso-trace__step.is-warn & {
    border-color: var(--warning);
    background: color-mix(in srgb, var(--warning) 12%, var(--bg));
    color: var(--warning);
  }
}

.sso-trace__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sso-trace__title {
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 600;
  line-height: 1.4;
}

.sso-trace__desc {
  color: var(--text-color-secondary);
  font-size: 11px;
  line-height: 1.5;
  word-break: break-all;

  &.is-error {
    color: var(--danger, #b91c1c);
  }
}

.sso-trace__landing-main {
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 500;
  line-height: 1.5;

  &.is-warn {
    color: var(--warning);
  }
}

.sso-trace__dest {
  padding: 8px 10px;
  border-radius: var(--shell-radius-row, 10px);
  border: 1px solid color-mix(in srgb, var(--success, #12b76a) 30%, var(--line));
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: 3px;

  &.is-warn {
    border-color: color-mix(in srgb, var(--warning) 35%, var(--line));
  }
}

.sso-trace__dest-target {
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 600;
  line-height: 1.4;

  .sso-trace__dest.is-warn & {
    color: var(--warning);
  }
}

.sso-trace__claims {
  margin-top: 2px;
}

.sso-trace__claims-toggle {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--action-blue, #2563eb);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.sso-trace__claims-list {
  margin: 6px 0 0;
  padding: 8px;
  border-radius: var(--shell-radius-row, 10px);
  border: 1px solid var(--line);
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: 4px;

  > div {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 11px;
  }

  dt {
    color: var(--text-color-secondary);
    flex: none;
    margin: 0;
  }

  dd {
    margin: 0;
    color: var(--text-color);
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.sso-checklist {
  padding: 14px 16px;
  border-radius: var(--shell-radius-content, 24px);
  border: 1px solid var(--shell-border, var(--line));
  background: var(--shell-surface-solid, var(--bg));
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sso-checklist__title {
  margin-bottom: 4px;
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 600;
}

.sso-checklist__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: 7px 8px;
  border: 0;
  border-radius: var(--shell-radius-row, 10px);
  background: transparent;
  cursor: pointer;
  font-size: var(--fs-12);
  text-align: left;

  &:hover {
    background: var(--bg-hover);
  }
}

.sso-checklist__label {
  color: var(--text-color);
}

.sso-checklist__state {
  font-weight: 500;

  &.is-ready {
    color: var(--success, #067647);
  }

  &.is-pending {
    color: var(--text-color-secondary);
  }

  &.is-error {
    color: var(--danger, #b91c1c);
  }
}

.sso-aside__guide {
  flex: 1;
  min-height: 0;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
}

.default-permissions-hint {
  margin-bottom: var(--space-3);
}

.login-save__scroll {
  height: 100%;
  overflow: auto;
  overscroll-behavior: contain;
  padding-inline-end: var(--space-3);
  container-type: inline-size;

  > * { max-width: 80rem; }
}

.method-picker {
  display: grid;
  width: 100%;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-2);

  :deep(.ant-radio-button-wrapper) {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    padding-inline: var(--space-1);
    border-inline-start-width: 1px;
    border-radius: var(--r-2);
    color: var(--text-color-secondary);
  }

  :deep(.ant-radio-button-wrapper:hover) {
    color: var(--ink-1);
  }

  :deep(.ant-radio-button-wrapper-checked:not(.ant-radio-button-wrapper-disabled)) {
    color: var(--ink-1);
    background: var(--shell-control-bg);
    border-color: var(--ink-1);
    font-weight: 600;
    box-shadow: none;
  }

  :deep(.ant-radio-button-wrapper::before) {
    display: none;
  }

  :deep(.ant-radio-button-wrapper > span:last-child) {
    min-width: 0;
  }
}

.method-picker__label,
.method-locked {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);

  img {
    flex: none;
    width: 1.125rem;
    height: 1.125rem;
    object-fit: contain;
  }
}

.method-picker__label {
  max-width: 100%;
  overflow: hidden;
  vertical-align: middle;

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.method-locked .form-help {
  margin: 0 0 0 var(--space-2);
}

.method-meta {
  flex: none;
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
}

.icon-control-row, .login-entry-switch {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.icon-preview {
  width: 2.75rem;
  height: 2.75rem;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-2);
  border: 1px solid var(--line);
  background: var(--bg-hover);
  overflow: hidden;

  img {
    width: 1.5rem;
    height: 1.5rem;
    object-fit: contain;
  }
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}

.callback-field, .login-entry-field { margin-bottom: 0; }
.callback-copy-btn { color: var(--ink-1); }

@container (max-width: 32rem) {
  .form-grid { grid-template-columns: minmax(0, 1fr); }
}

@container (max-width: 28rem) {
  .method-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
