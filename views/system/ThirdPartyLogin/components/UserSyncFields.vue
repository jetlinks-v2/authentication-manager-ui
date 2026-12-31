<template>
  <div class="sync-workspace">
    <div class="sync-workspace__left" data-steps="userSync">
      <!-- 顶部总控开关卡 -->
      <div class="sync-master-card">
        <div class="setting-row">
          <div class="setting-row__copy">
            <div class="setting-row__title">{{ $t('ScimConfig.enabled') }}</div>
            <div class="setting-row__desc">{{ $t('ScimConfig.description') }}</div>
          </div>
          <div class="setting-row__actions">
            <a-button v-if="showGoSync" size="small" @click="emit('go-sync')">
              {{ $t('ThirdPartyLogin.goSyncUsers') }}
            </a-button>
            <a-switch v-model:checked="userSync.enabled" :aria-label="$t('ScimConfig.enabled')" />
          </div>
        </div>
      </div>

      <template v-if="userSync.enabled">
        <!-- 节点 1：鉴权与静态变量 -->
        <section
          data-step="connection"
          data-section="connection"
          class="sync-node"
          :class="{
            'is-open': activeNode === 'connection',
            'is-ready': syncNodeReady.connection && !nodeErrorCount('connection'),
            'is-error': nodeErrorCount('connection') > 0,
          }"
        >
          <div class="sync-node__head" role="button" tabindex="0" @click="toggleSyncNode('connection')" @keydown.enter.prevent="toggleSyncNode('connection')">
            <div class="sync-node__left">
              <span class="sync-node__index">{{ nodeErrorCount('connection') > 0 ? '!' : syncNodeReady.connection ? '✓' : '1' }}</span>
              <div class="sync-node__copy">
                <div class="sync-node__title">
                  <span>{{ $t('ScimConfig.connection') }}</span>
                  <a-badge v-if="nodeErrorCount('connection')" :count="nodeErrorCount('connection')" size="small" />
                </div>
                <div class="sync-node__summary">{{ connectionSummary }}</div>
              </div>
            </div>
            <span class="sync-node__action">
              {{ $t(activeNode === 'connection' ? 'ThirdPartyLogin.nodeCollapse' : 'ThirdPartyLogin.nodeEdit') }}
            </span>
          </div>
          <div v-show="activeNode === 'connection'" class="sync-node__body">
            <div class="user-sync-fields">
              <a-form-item
                :label="$t('ScimConfig.authType')" :name="['userSync', 'authType']"
                :extra="reuseDisabled ? $t('ScimConfig.reuseDisabled') : undefined"
              >
                <a-select v-model:value="userSync.authType" :options="authTypes" />
              </a-form-item>
              <a-form-item v-if="reuse || oauth" :label="$t('ScimConfig.scope')" :name="['userSync', 'scope']">
                <a-input v-model:value="userSync.scope" :placeholder="$t('ScimConfig.scopeExample')" />
              </a-form-item>
              <template v-if="oauth">
                <a-form-item class="full-width" :label="$t('ThirdPartyLogin.tokenUrl')" :name="['userSync', 'tokenUrl']" :rules="tokenUrlRules">
                  <a-input v-model:value="userSync.tokenUrl" :placeholder="$t('ScimConfig.tokenUrlExample')" />
                </a-form-item>
                <a-form-item :label="$t('ThirdPartyLogin.clientId')" :name="['userSync', 'clientId']" :rules="requiredRules">
                  <a-input v-model:value="userSync.clientId" />
                </a-form-item>
              </template>
              <a-form-item
                v-if="namedToken" :label="$t(queryToken ? 'ScimConfig.paramName' : 'ScimConfig.headerName')"
                :name="['userSync', 'tokenParamName']" :rules="tokenNameRules"
              >
                <a-input v-model:value="userSync.tokenParamName" :placeholder="queryToken ? 'access_token' : 'X-Api-Key'" />
              </a-form-item>
              <a-form-item
                v-if="!reuse" :key="userSync.authType"
                :label="$t(oauth ? 'ThirdPartyLogin.clientSecret' : namedToken ? 'ScimConfig.tokenValue' : 'ScimConfig.bearerToken')"
                :name="['userSync', 'clientSecret']" :rules="keepSecret ? keepSecretRules : requiredRules"
              >
                <a-input-password
                  v-model:value="userSync.clientSecret" autocomplete="new-password"
                  :placeholder="$t(keepSecret ? 'ThirdPartyLogin.keepSecretPlaceholder' : 'ThirdPartyLogin.secretPlaceholder')"
                />
              </a-form-item>
              <a-collapse v-model:active-key="staticPanel" ghost class="mapping full-width">
                <a-collapse-panel key="variables" force-render :header="staticVariablesHeader">
                  <a-form-item class="no-bottom" :name="['userSync', 'variables']" :rules="variableRules('variables')" :extra="$t('ScimConfig.staticHint')">
                    <div v-for="(row, index) in rows.variables" :key="row._uid" class="variable-row">
                      <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.variableName')" />
                      <a-input v-model:value="row.value" :placeholder="$t('ScimConfig.fixedValue')" />
                      <a-button type="link" danger @click="removeVariableRow('variables', index)">{{ $t('ScimConfig.removeVariable') }}</a-button>
                    </div>
                    <a-button type="dashed" size="small" @click="rows.variables.push(createKeyValueRow())">{{ $t('ScimConfig.addVariable') }}</a-button>
                  </a-form-item>
                </a-collapse-panel>
              </a-collapse>
            </div>
          </div>
        </section>

        <!-- 节点 2 / 3 / 4：组织 / 角色 / 成员接口 -->
        <section
          v-for="(section, sectionIndex) in endpoints"
          :key="section.target"
          :data-step="section.target === 'users' ? 'members' : section.target"
          :data-section="section.title"
          class="sync-node"
          :class="{
            'is-open': activeNode === section.target,
            'is-ready': syncNodeReady[section.target] && !nodeErrorCount(section.target),
            'is-error': nodeErrorCount(section.target) > 0,
          }"
        >
          <div class="sync-node__head" role="button" tabindex="0" @click="toggleSyncNode(section.target)" @keydown.enter.prevent="toggleSyncNode(section.target)">
            <div class="sync-node__left">
              <span class="sync-node__index">{{ nodeErrorCount(section.target) > 0 ? '!' : syncNodeReady[section.target] ? '✓' : sectionIndex + 2 }}</span>
              <div class="sync-node__copy">
                <div class="sync-node__title">
                  <span>{{ $t(`ScimConfig.${section.title}`) }}</span>
                  <a-badge v-if="nodeErrorCount(section.target)" :count="nodeErrorCount(section.target)" size="small" />
                </div>
                <div class="sync-node__summary">{{ endpointSummary(section.target) }}</div>
              </div>
            </div>
            <span class="sync-node__action">
              {{ $t(activeNode === section.target ? 'ThirdPartyLogin.nodeCollapse' : 'ThirdPartyLogin.nodeEdit') }}
            </span>
          </div>
          <div v-show="activeNode === section.target" class="sync-node__body">
            <div v-if="section.toggle && !userSync[section.toggle]" class="sync-row setting-row">
              <a-form-item class="setting-row__form-item" :label="$t(`ScimConfig.${section.toggle}`)"
                :name="['userSync', section.toggle]" :extra="$t(`ScimConfig.${section.target}Hint`)">
                <div class="setting-row__control">
                  <a-switch v-model:checked="userSync[section.toggle]" :aria-label="$t(`ScimConfig.${section.toggle}`)" />
                  <span class="setting-row__state">{{ $t('ScimConfig.optionalDisabled') }}</span>
                </div>
              </a-form-item>
            </div>
            <div v-else class="user-sync-fields">
              <div class="panel-block__head full-width">
                <span class="panel-block__title">{{ $t(`ScimConfig.${section.title}`) }}</span>
                <a-button size="small" class="mapping-strip__toggle" @click="toggleMapping(section.target)">
                  {{ $t(panels[section.target].length ? 'ScimConfig.collapseMapping' : 'ScimConfig.expandMapping') }}
                </a-button>
              </div>
        <div :class="section.toggle ? 'sync-row full-width' : 'full-width'">
          <a-form-item v-if="section.toggle" class="sync-row__toggle" :label="$t(`ScimConfig.${section.toggle}`)"
            :name="['userSync', section.toggle]" :extra="$t(`ScimConfig.${section.target}Hint`)">
            <a-switch v-model:checked="userSync[section.toggle]" :aria-label="$t(`ScimConfig.${section.toggle}`)" />
          </a-form-item>
          <a-form-item class="endpoint-url-item" :label="$t(`ScimConfig.${section.url}`)" :name="['userSync', section.url]"
            :rules="section.toggle ? listRules : usersRules">
            <div class="endpoint-row">
              <a-input
                v-model:value="userSync[section.url]"
                :placeholder="$t(`ScimConfig.${section.url}Example`)"
                @blur="rememberCursor(section.url, $event)"
                @keyup="rememberCursor(section.url, $event)"
                @mouseup="rememberCursor(section.url, $event)"
              >
                <template #addonBefore>
                  <a-select
                    :value="requestState[section.target].method"
                    :aria-label="$t('ScimConfig.requestMethod')"
                    class="endpoint-method-select"
                    :class="`endpoint-method-select--${requestState[section.target].method.toLowerCase()}`"
                    :options="requestMethods"
                    @change="onMethodChange(section.target, $event)"
                  />
                </template>
              </a-input>
              <a-popover
                v-model:open="pickerOpen[section.target]"
                trigger="click"
                placement="bottomRight"
                :overlay-class-name="`variable-picker-popover variable-picker-popover--${section.target}`"
              >
                <template #content>
                  <div class="variable-picker">
                    <div v-for="source in variableSources(section.target)" :key="source.label" class="variable-picker__group">
                      <div class="variable-picker__title">{{ $t(`ScimConfig.${source.label}`) }}</div>
                      <div class="variable-picker__items">
                        <button
                          v-for="name in source.names"
                          :key="name"
                          type="button"
                          class="variable-picker__item variable-tag"
                          :title="variableDetail(name) || undefined"
                          @click="insertUrlVariable(section.url, name, section.target)"
                        >
                          <code class="variable-picker__token">{{ '{' + name + '}' }}</code>
                          <span v-if="variableDetail(name)" class="variable-picker__meta">{{ variableDetail(name) }}</span>
                        </button>
                      </div>
                    </div>
                    <div class="variable-picker__footer">
                      <a-button size="small" @click="quickAddStaticVariable(section.target)">
                        <template #icon><AIcon type="PlusOutlined" /></template>
                        {{ $t('ScimConfig.addStaticVariable') }}
                      </a-button>
                    </div>
                  </div>
                </template>
                <a-button class="variable-picker-trigger">
                  {{ $t('ScimConfig.insertVariable') }}
                  <AIcon type="DownOutlined" />
                </a-button>
              </a-popover>
              <j-permission-button :has-permission="THIRD_PARTY_PERMISSION.save" :loading="loading[section.target]"
                @click="inspect(section.target)">{{ $t('ScimConfig.inspect') }}</j-permission-button>
            </div>
            <div v-if="requestPreview(section.target, section.url)" class="url-preview">
              <div class="url-preview__line">
                <span class="url-preview__label">{{ $t('ScimConfig.urlPreview') }}</span>
                <code class="url-preview__value">{{ requestPreview(section.target, section.url)?.resolved }}</code>
                <span v-if="requestPreview(section.target, section.url)?.missingText" class="url-preview__warning">
                  {{ $t('ScimConfig.undefinedVariables', { variables: requestPreview(section.target, section.url)?.missingText }) }}
                </span>
              </div>
              <div v-if="requestPreview(section.target, section.url)?.headersText" class="url-preview__line">
                <span class="url-preview__label">{{ $t('ScimConfig.requestHeaders') }}{{ $t('ScimConfig.colonSeparator') }}</span>
                <code class="url-preview__value">{{ requestPreview(section.target, section.url)?.headersText }}</code>
              </div>
              <div v-if="requestPreview(section.target, section.url)?.bodyText" class="url-preview__body">
                <span class="url-preview__label">{{ $t('ScimConfig.bodyPreview') }}</span>
                <pre class="url-preview__pre">{{ requestPreview(section.target, section.url)?.bodyText }}</pre>
              </div>
            </div>
          </a-form-item>
        </div>
        <template v-if="!section.toggle || userSync[section.toggle]">
          <a-form-item
            class="full-width request-config-item"
            :name="['userSync', section.request]"
            :rules="requestRules(section.target)"
          >
            <div class="request-pills-bar">
              <button
                type="button"
                class="request-pill"
                :class="{ 'is-open': requestPanels[section.target].headers }"
                @click="requestPanels[section.target].headers = !requestPanels[section.target].headers"
              >
                <span>{{ requestPanels[section.target].headers ? '▾' : '▸' }}</span>
                <span>{{ $t('ScimConfig.requestHeaders') }}</span>
                <span class="request-pill__count">{{ configuredHeaderCount(section.target) }}</span>
              </button>
              <button
                v-if="requestState[section.target].method === 'POST'"
                type="button"
                class="request-pill"
                :class="{ 'is-open': requestPanels[section.target].body }"
                @click="requestPanels[section.target].body = !requestPanels[section.target].body"
              >
                <span>{{ requestPanels[section.target].body ? '▾' : '▸' }}</span>
                <span>{{ $t('ScimConfig.requestBody') }}</span>
                <span class="request-pill__count">
                  {{ $t(requestState[section.target].bodyType === 'form' ? 'ScimConfig.bodyTypeForm' : 'ScimConfig.bodyTypeJson') }}
                </span>
              </button>
            </div>
            <div
              v-if="requestPanels[section.target].headers || (requestState[section.target].method === 'POST' && requestPanels[section.target].body)"
              class="request-sub-stack"
            >
              <div v-if="requestPanels[section.target].headers" class="request-sub-panel">
                <div class="request-sub-panel__head">
                  <span class="request-sub-panel__title">{{ $t('ScimConfig.requestHeadersTitle') }}</span>
                  <a-button size="small" type="dashed" @click="requestRows[section.target].headers.push(createKeyValueRow())">
                    <template #icon><AIcon type="PlusOutlined" /></template>
                    {{ $t('ScimConfig.addHeader') }}
                  </a-button>
                </div>
                <div v-if="!requestRows[section.target].headers.length" class="request-sub-panel__empty">
                  {{ $t('ScimConfig.requestEmptyHint') }}
                </div>
                <div v-for="(row, index) in requestRows[section.target].headers" :key="row._uid" class="variable-row">
                  <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.headerKeyPlaceholder')" />
                  <div class="request-var-input">
                    <a-input
                      v-model:value="row.value"
                      :placeholder="$t('ScimConfig.headerValuePlaceholder')"
                      @blur="rememberTextCursor(`header:${section.target}:${row._uid}`, $event)"
                      @keyup="rememberTextCursor(`header:${section.target}:${row._uid}`, $event)"
                      @mouseup="rememberTextCursor(`header:${section.target}:${row._uid}`, $event)"
                    />
                    <a-popover
                      v-model:open="extraPickerOpen[`header:${section.target}:${row._uid}`]"
                      trigger="click"
                      placement="bottomRight"
                      overlay-class-name="variable-picker-popover"
                    >
                      <template #content>
                        <div class="variable-picker">
                          <div v-for="source in variableSources(section.target)" :key="source.label" class="variable-picker__group">
                            <div class="variable-picker__title">{{ $t(`ScimConfig.${source.label}`) }}</div>
                            <div class="variable-picker__items">
                              <button
                                v-for="name in source.names"
                                :key="name"
                                type="button"
                                class="variable-picker__item variable-tag"
                                :title="variableDetail(name) || undefined"
                                @click="insertRowVariable(section.target, 'headers', row, name)"
                              >
                                <code class="variable-picker__token">{{ '{' + name + '}' }}</code>
                                <span v-if="variableDetail(name)" class="variable-picker__meta">{{ variableDetail(name) }}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </template>
                      <a-button size="small" class="request-var-btn" :title="$t('ScimConfig.insertVariable')">{x}</a-button>
                    </a-popover>
                  </div>
                  <a-button type="link" danger @click="removeRequestRow(section.target, 'headers', index)">
                    {{ $t('ScimConfig.removeVariable') }}
                  </a-button>
                </div>
              </div>

              <div v-if="requestState[section.target].method === 'POST' && requestPanels[section.target].body" class="request-sub-panel">
                <div class="request-sub-panel__head">
                  <div class="request-sub-panel__title-group">
                    <span class="request-sub-panel__title">{{ $t('ScimConfig.requestBodyTitle') }}</span>
                    <a-radio-group
                      v-model:value="requestState[section.target].bodyType"
                      size="small"
                      class="request-body-type"
                    >
                      <a-radio-button value="json">{{ $t('ScimConfig.bodyTypeJson') }}</a-radio-button>
                      <a-radio-button value="form">{{ $t('ScimConfig.bodyTypeForm') }}</a-radio-button>
                    </a-radio-group>
                  </div>
                  <div v-if="requestState[section.target].bodyType === 'json'" class="request-sub-panel__actions">
                    <a-button size="small" @click="formatJsonBody(section.target)">
                      {{ $t('ScimConfig.formatJson') }}
                    </a-button>
                    <a-popover
                      v-model:open="extraPickerOpen[`body:${section.target}`]"
                      trigger="click"
                      placement="bottomRight"
                      overlay-class-name="variable-picker-popover"
                    >
                      <template #content>
                        <div class="variable-picker">
                          <div v-for="source in variableSources(section.target)" :key="source.label" class="variable-picker__group">
                            <div class="variable-picker__title">{{ $t(`ScimConfig.${source.label}`) }}</div>
                            <div class="variable-picker__items">
                              <button
                                v-for="name in source.names"
                                :key="name"
                                type="button"
                                class="variable-picker__item variable-tag"
                                :title="variableDetail(name) || undefined"
                                @click="insertBodyVariable(section.target, name)"
                              >
                                <code class="variable-picker__token">{{ '{' + name + '}' }}</code>
                                <span v-if="variableDetail(name)" class="variable-picker__meta">{{ variableDetail(name) }}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </template>
                      <a-button size="small">
                        {{ $t('ScimConfig.insertVariable') }}
                        <AIcon type="DownOutlined" />
                      </a-button>
                    </a-popover>
                  </div>
                  <a-button
                    v-else
                    size="small"
                    type="dashed"
                    @click="requestRows[section.target].formFields.push(createKeyValueRow())"
                  >
                    <template #icon><AIcon type="PlusOutlined" /></template>
                    {{ $t('ScimConfig.addFormField') }}
                  </a-button>
                </div>

                <template v-if="requestState[section.target].bodyType === 'json'">
                  <a-textarea
                    v-model:value="requestState[section.target].body"
                    :rows="5"
                    class="request-json-textarea"
                    :placeholder="$t('ScimConfig.jsonBodyPlaceholder')"
                    @blur="rememberTextCursor(`body:${section.target}`, $event)"
                    @keyup="rememberTextCursor(`body:${section.target}`, $event)"
                    @mouseup="rememberTextCursor(`body:${section.target}`, $event)"
                  />
                  <div class="request-json-status">
                    <span
                      v-if="requestState[section.target].body?.trim()"
                      :class="jsonBodyValid(section.target) ? 'request-json-status__ok' : 'request-json-status__err'"
                    >
                      {{ $t(jsonBodyValid(section.target) ? 'ScimConfig.jsonBodyValid' : 'ScimConfig.jsonBodyInvalid') }}
                    </span>
                    <span class="request-json-status__hint">{{ $t('ScimConfig.jsonNumericHint') }}</span>
                  </div>
                </template>
                <template v-else>
                  <div v-if="!requestRows[section.target].formFields.length" class="request-sub-panel__empty">
                    {{ $t('ScimConfig.requestEmptyHint') }}
                  </div>
                  <div v-for="(row, index) in requestRows[section.target].formFields" :key="row._uid" class="variable-row">
                    <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.formKeyPlaceholder')" />
                    <div class="request-var-input">
                      <a-input
                        v-model:value="row.value"
                        :placeholder="$t('ScimConfig.formValuePlaceholder')"
                        @blur="rememberTextCursor(`form:${section.target}:${row._uid}`, $event)"
                        @keyup="rememberTextCursor(`form:${section.target}:${row._uid}`, $event)"
                        @mouseup="rememberTextCursor(`form:${section.target}:${row._uid}`, $event)"
                      />
                      <a-popover
                        v-model:open="extraPickerOpen[`form:${section.target}:${row._uid}`]"
                        trigger="click"
                        placement="bottomRight"
                        overlay-class-name="variable-picker-popover"
                      >
                        <template #content>
                          <div class="variable-picker">
                            <div v-for="source in variableSources(section.target)" :key="source.label" class="variable-picker__group">
                              <div class="variable-picker__title">{{ $t(`ScimConfig.${source.label}`) }}</div>
                              <div class="variable-picker__items">
                                <button
                                  v-for="name in source.names"
                                  :key="name"
                                  type="button"
                                  class="variable-picker__item variable-tag"
                                  :title="variableDetail(name) || undefined"
                                  @click="insertRowVariable(section.target, 'formFields', row, name)"
                                >
                                  <code class="variable-picker__token">{{ '{' + name + '}' }}</code>
                                  <span v-if="variableDetail(name)" class="variable-picker__meta">{{ variableDetail(name) }}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </template>
                        <a-button size="small" class="request-var-btn" :title="$t('ScimConfig.insertVariable')">{x}</a-button>
                      </a-popover>
                    </div>
                    <a-button type="link" danger @click="removeRequestRow(section.target, 'formFields', index)">
                      {{ $t('ScimConfig.removeVariable') }}
                    </a-button>
                  </div>
                </template>
              </div>
            </div>
          </a-form-item>
          <a-alert v-if="errors[section.target]" class="full-width" type="error" show-icon :message="errors[section.target]" />
          <div v-if="autoFillCount(section.target) > 0" class="smart-match-bar full-width">
            <span class="smart-match-bar__text">
              {{ $t('ScimConfig.autoFillMappings', { count: autoFillCount(section.target) }) }}
            </span>
            <a-button type="primary" size="small" @click="applyAutoFill(section.target)">
              {{ $t('ScimConfig.autoFillAction') }}
            </a-button>
          </div>
          <div class="endpoint-workspace full-width">
            <div class="endpoint-config">
              <div class="rule-summary">
                <div class="rule-summary__tags">
                  <template v-if="section.target === 'users'">
                    <span class="rule-summary__item">{{ $t('ScimConfig.externalIdField') }}{{ $t('ScimConfig.colonSeparator') }}<strong>{{ formatFullFieldPath(userSync.mapping.usersListPath, userSync.externalIdField) || 'id' }}</strong></span>
                    <span class="rule-summary__dot">·</span>
                    <span class="rule-summary__item">{{ currentQueryModeLabel }}</span>
                  </template>
                  <template v-if="configuredMappingChips(section.target).length">
                    <span v-if="section.target === 'users'" class="rule-summary__dot">·</span>
                    <span v-for="chip in configuredMappingChips(section.target)" :key="chip.key" class="rule-summary__item">
                      {{ chip.label }}{{ $t('ScimConfig.colonSeparator') }}<strong>{{ chip.value }}</strong>
                    </span>
                  </template>
                  <span v-else-if="section.target !== 'users'" class="rule-summary__muted">{{ $t('ScimConfig.mappingSummaryDefault') }}</span>
                </div>
              </div>
              <div v-show="panels[section.target].length" class="mapping-strip">
                <div v-if="section.target === 'users'" class="user-sync-options">
                  <a-form-item :label="$t('ScimConfig.externalIdField')" :name="['userSync', 'externalIdField']">
                    <a-auto-complete
                      :value="externalIdDisplayValue()"
                      :options="choices.users.fullFields.length ? choices.users.fullFields : idFields"
                      placeholder="id"
                      @update:value="onExternalIdPathChange(String($event ?? ''))"
                      @blur="clearPathDraft('users:externalIdField')"
                    >
                      <template #option="{ value, label }">
                        <span class="field-option-row">
                          <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                          <span v-if="choices.users.example(value)" class="field-option-sample">{{ choices.users.example(value) }}</span>
                        </span>
                      </template>
                    </a-auto-complete>
                  </a-form-item>
                  <a-form-item :label="$t('ScimConfig.queryMode')" :name="['userSync', 'queryMode']">
                    <a-select v-model:value="userSync.queryMode" :options="queryModes" />
                  </a-form-item>
                </div>
                <div class="mapping-strip__body">
                  <div class="form-help mapping-hint">
                    {{ results[section.target] ? $t('ScimConfig.mappingHint') : $t('ScimConfig.inspectTip') }}
                  </div>
                  <div class="user-sync-fields">
                    <a-form-item
                      v-for="[key, placeholder, options] in section.fields"
                      :key="key"
                      :label="$t(`ScimConfig.${key}`)"
                      :name="['userSync', 'mapping', key]"
                    >
                      <a-auto-complete
                        :value="mappingDisplayValue(section.target, key, options)"
                        :options="options === 'fields' ? choices[section.target].fullFields : choices[section.target][options]"
                        :placeholder="placeholder"
                        @update:value="onMappingFieldChange(section.target, key, options, String($event ?? ''))"
                        @blur="clearPathDraft(`${section.target}:${key}`)"
                      >
                        <template #option="{ value, label }">
                          <span class="field-option-row">
                            <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                            <span v-if="options === 'fields' && choices[section.target].example(value)" class="field-option-sample">
                              {{ choices[section.target].example(value) }}
                            </span>
                          </span>
                        </template>
                      </a-auto-complete>
                    </a-form-item>
                  </div>
                </div>
              </div>
              <a-form-item v-if="section.exports" class="exports-block" :label="$t('ScimConfig.exports')"
                :name="['userSync', 'mapping', section.exports]" :rules="variableRules(section.exports)">
                <div v-if="quickExportCandidates(section.target, section.exports).length" class="quick-export-bar">
                  <span class="quick-export-bar__label">{{ $t('ScimConfig.quickExportLabel') }}</span>
                  <button
                    v-for="candidate in quickExportCandidates(section.target, section.exports)"
                    :key="candidate.path"
                    type="button"
                    class="quick-export-chip"
                    @click="quickExportField(section.target, section.exports, candidate.path)"
                  >
                    <span>+ {{ candidate.path }}</span>
                    <span v-if="candidate.sample" class="quick-export-chip__sample">{{ candidate.sample }}</span>
                  </button>
                </div>
                <div v-if="!rows[section.exports].length" class="exports-empty">
                  <span class="exports-empty__hint">{{ $t('ScimConfig.exportsEmptyHint') }}</span>
                  <a-button size="small" type="dashed" @click="rows[section.exports].push(createKeyValueRow())">
                    <template #icon><AIcon type="PlusOutlined" /></template>
                    {{ $t('ScimConfig.addVariable') }}
                  </a-button>
                </div>
                <template v-else>
                  <div v-for="(row, index) in rows[section.exports]" :key="row._uid" class="variable-row">
                    <a-input v-model:value="row.name" :placeholder="$t('ScimConfig.variableName')" />
                    <a-auto-complete
                      :value="exportFieldDisplayValue(section.target, section.exports, row._uid, row.value)"
                      :options="choices[section.target].fullFields"
                      :placeholder="$t('ScimConfig.fieldPath')"
                      @update:value="onExportFieldChange(section.target, section.exports, row, String($event ?? ''))"
                      @blur="clearPathDraft(`export:${section.exports}:${row._uid}`)"
                    >
                      <template #option="{ value, label }">
                        <span class="field-option-row">
                          <a-tag class="field-option-tag">{{ label || value || '$' }}</a-tag>
                          <span v-if="choices[section.target].example(value)" class="field-option-sample">
                            {{ choices[section.target].example(value) }}
                          </span>
                        </span>
                      </template>
                    </a-auto-complete>
                    <a-button type="link" danger @click="removeVariableRow(section.exports, index)">{{ $t('ScimConfig.removeVariable') }}</a-button>
                  </div>
                  <a-button type="dashed" size="small" @click="rows[section.exports].push(createKeyValueRow())">{{ $t('ScimConfig.addVariable') }}</a-button>
                </template>
              </a-form-item>
            </div>
              </div>
            </template>
            </div>
          </div>
        </section>
      </template>
    </div>

    <!-- 右侧固定验收与配置说明栏 -->
    <aside class="sync-aside">
      <div class="sync-aside__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          class="sync-aside__tab"
          :class="{ 'is-active': asideTab === 'verify' }"
          @click="asideTab = 'verify'"
        >
          {{ $t('ScimConfig.asideVerify') }}
        </button>
        <button
          type="button"
          role="tab"
          class="sync-aside__tab"
          :class="{ 'is-active': asideTab === 'guide' }"
          @click="asideTab = 'guide'"
        >
          {{ $t('ScimConfig.asideGuide') }}
        </button>
      </div>

      <div v-show="asideTab === 'verify'" class="sync-aside__verify">
        <section v-if="userSync.enabled" class="sync-aside-card" data-section="preview">
          <div class="preview-header">
            <div class="preview-header__title">{{ $t('ScimConfig.preview') }}</div>
            <j-permission-button :has-permission="THIRD_PARTY_PERMISSION.save" size="small" type="primary" :loading="testing" :disabled="!testConnection" @click="test">
              {{ $t('ScimConfig.test') }}
            </j-permission-button>
          </div>
          <div v-if="!preview" class="sync-aside-card__empty">
            {{ $t('ScimConfig.verifyEmptyHint') }}
          </div>
          <a-alert
            v-if="preview" class="user-sync-preview" show-icon role="status"
            :type="previewType"
            :message="$t(preview.usersConnected ? 'ScimConfig.connected' : reuse ? 'ScimConfig.reuseFailed' : 'ScimConfig.failed')"
          >
            <template v-if="hasPreviewDescription" #description>
              <div v-if="preview.error" class="preview-error">{{ preview.error }}</div>
              <div v-if="userSync.fetchGroups && (!preview.supportsGroups || preview.groups?.length)">
                <template v-if="!preview.supportsGroups">
                  {{ $t('ScimConfig.groupsUnsupported') }}
                  <div>{{ userSync.groupsUrl.trim() }}</div>
                </template>
                <div v-else-if="preview.groups?.length">
                  {{ $t('ScimConfig.groupSamples') }}:
                  <a-tag v-for="group in preview.groups" :key="group.id">
                    {{ group.displayName }}{{ group.memberCount ? ` (${group.memberCount})` : '' }}
                  </a-tag>
                </div>
              </div>
              <div v-if="userSync.fetchRoles && (!preview.supportsRoles || preview.roles?.length)" class="role-preview">
                <template v-if="!preview.supportsRoles">
                  {{ $t('ScimConfig.rolesUnsupported') }}
                  <div>{{ userSync.rolesUrl.trim() }}</div>
                </template>
                <div v-else-if="preview.roles?.length">
                  {{ $t('ScimConfig.roleSamples') }}:
                  <a-tag v-for="role in preview.roles" :key="role.id">
                    {{ role.displayName }}{{ role.memberCount ? ` (${role.memberCount})` : '' }}
                  </a-tag>
                </div>
              </div>
            </template>
          </a-alert>
          <div v-if="preview?.usersConnected && preview.samples.length" class="sample-limit-hint">
            {{ $t('ScimConfig.sampleLimitHint') }}
          </div>
          <a-table
            v-if="preview?.usersConnected && preview.samples.length" class="user-sync-samples"
            :columns="sampleColumns" :data-source="sampleRows" :pagination="false" size="small"
            table-layout="fixed" :scroll="{ x: 520 }"
          >
            <template #bodyCell="{ column, record, text }">
              <strong v-if="column.dataIndex === 'externalUserId'">{{ text }}</strong>
              <template v-else-if="column.dataIndex === 'departmentNames'">
                {{ record.departmentNames?.length ? record.departmentNames.join($t('ScimConfig.listSeparator')) : $t('comm.table.empty') }}
              </template>
              <StatusTag
                v-else-if="column.dataIndex === 'active'"
                :bordered="false"
                :status="record.active ? 'success' : 'error'"
                :text="$t(record.active ? 'PreProvision.active' : 'PreProvision.inactive')"
              />
              <template v-else>{{ text || $t('comm.table.empty') }}</template>
            </template>
          </a-table>
        </section>

        <section v-if="userSync.enabled" class="sync-aside-card">
          <div class="preview-header">
            <div class="preview-header__title">
              {{ activeSampleTarget ? $t('ScimConfig.sampleTargetTitle', { target: $t(`ScimConfig.${activeSampleTarget === 'users' ? 'members' : activeSampleTarget}`) }) : $t('ScimConfig.rawSample') }}
            </div>
            <a-button
              v-if="activeSampleTarget && autoFillCount(activeSampleTarget) > 0"
              size="small"
              @click="applyAutoFill(activeSampleTarget)"
            >
              {{ $t('ScimConfig.autoFillAction') }}
            </a-button>
          </div>
          <div v-if="!activeSampleTarget" class="sync-aside-card__empty">
            {{ $t('ScimConfig.sampleEmptyHint') }}
          </div>
          <pre v-else class="sample-json">{{ JSON.stringify(results[activeSampleTarget]?.rawSample, null, 2) }}</pre>
        </section>

        <div v-if="!userSync.enabled" class="sync-aside-card__empty">
          {{ $t('ScimConfig.description') }}
        </div>
      </div>

      <div v-show="asideTab === 'guide'" class="sync-aside__guide">
        <slot name="guide" />
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FormInstance } from 'ant-design-vue'
import { StatusTag } from '@jetlinks-web-core/components'
import { onlyMessage } from '@jetlinks-web-core/utils'
import type { UserSyncEndpointRequest, UserSyncRequestMethod, UserSyncSsoCredentials, ThirdPartyUserSyncTestResult, ThirdPartyUserSyncConfig, testUserSyncConnection } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import type { InspectResult, InspectTarget, inspectUserSyncEndpoint } from '@authentication-manager-ui/api/system/thirdPartyUserSync'
import { THIRD_PARTY_PERMISSION, USER_SYNC_AUTH_TYPE, USER_SYNC_QUERY_MODE } from '../constants'
import type { FieldError, UserSyncSection } from '../Save/sections'
import { canKeepUserSyncSecret, endpointRequestDraft, hasOnlyAllowedVariables, isUserSyncHeaderName, isUserSyncJsonBody, isUserSyncTokenName, isUserSyncUrl, listVariables, missingUserSyncDimension, replaceUnquotedNumericPlaceholders, userSyncPayload, userSyncSamples, userVariables, validVariableNames } from '../model'
import { formatFullFieldPath, inspectFields, splitFullFieldPath, suggestMappings, type SuggestedMappingKey } from './inspectFields'

defineOptions({ name: 'ThirdPartyLoginUserSyncFields' })

const props = withDefaults(defineProps<{
  sso: UserSyncSsoCredentials
  userSync: ThirdPartyUserSyncConfig
  saved?: ThirdPartyUserSyncConfig
  appId: string
  showGoSync?: boolean
  form?: FormInstance
  activeSection?: UserSyncSection
  sectionErrors?: { connection: number; groups: number; roles: number; members: number }
  testConnection?: typeof testUserSyncConnection
  inspectEndpoint: typeof inspectUserSyncEndpoint
}>(), {
  activeSection: 'connection',
})
const emit = defineEmits<{
  (event: 'go-sync'): void
  (event: 'step-change', section: UserSyncSection): void
  (event: 'validation-error', payload: { errorFields: FieldError[]; outOfDate: boolean }): void
}>()
type SyncNodeKey = 'connection' | 'groups' | 'roles' | 'users'
const activeNode = ref<SyncNodeKey | ''>(props.activeSection === 'members' ? 'users' : props.activeSection)
const asideTab = ref<'verify' | 'guide'>('verify')
const lastInspectedTarget = ref<InspectTarget | ''>('')
watch(() => props.activeSection, section => {
  activeNode.value = section === 'members' ? 'users' : section
})
function toggleSyncNode(node: SyncNodeKey) {
  activeNode.value = activeNode.value === node ? '' : node
  emit('step-change', node === 'users' ? 'members' : node)
}
function nodeErrorCount(node: SyncNodeKey): number {
  const counts = props.sectionErrors
  if (!counts) return 0
  if (node === 'connection') return counts.connection || 0
  if (node === 'users') return counts.members || 0
  if (node === 'groups') return counts.groups || 0
  if (node === 'roles') return counts.roles || 0
  return 0
}
const activeSampleTarget = computed<InspectTarget | ''>(() => {
  if (lastInspectedTarget.value && results[lastInspectedTarget.value]) return lastInspectedTarget.value
  for (const target of ['users', 'groups', 'roles'] as const) {
    if (results[target]) return target
  }
  return ''
})
const { t } = useI18n()
const endpoints = [
  {
    target: 'groups', title: 'groups', toggle: 'fetchGroups', url: 'groupsUrl', request: 'groupsRequest', exports: 'groupVariables',
    fields: [['groupIdField', 'id', 'fields'], ['groupNameField', 'displayName', 'fields']],
  },
  {
    target: 'roles', title: 'roles', toggle: 'fetchRoles', url: 'rolesUrl', request: 'rolesRequest', exports: 'roleVariables',
    fields: [['roleIdField', 'id', 'fields'], ['roleNameField', 'displayName', 'fields']],
  },
  {
    target: 'users', title: 'members', toggle: undefined, url: 'usersUrl', request: 'usersRequest', exports: undefined,
    fields: [
      ['usersTotalPath', 'totalResults', 'totals'],
      ['usernameField', 'userName', 'fields'], ['displayNameField', 'displayName', 'fields'],
      ['emailField', 'emails', 'fields'], ['telephoneField', 'phoneNumbers', 'fields'],
      ['activeField', 'active', 'fields'], ['activeValue', 'true', 'activeValues'],
    ],
  },
] as const
const requestKeyMap: Record<InspectTarget, 'groupsRequest' | 'rolesRequest' | 'usersRequest'> = {
  groups: 'groupsRequest',
  roles: 'rolesRequest',
  users: 'usersRequest',
}
const requestState = reactive<Record<InspectTarget, UserSyncEndpointRequest>>({
  groups: endpointRequestDraft(props.userSync.groupsRequest),
  roles: endpointRequestDraft(props.userSync.rolesRequest),
  users: endpointRequestDraft(props.userSync.usersRequest),
})
function syncEndpointRequest(target: InspectTarget) {
  const key = requestKeyMap[target]
  const current = requestState[target]
  const hasHeaders = Object.keys(current.headers ?? {}).some(name => name.trim())
  if (current.method === 'GET' && !hasHeaders) {
    delete props.userSync[key]
  } else if (current.method === 'GET') {
    props.userSync[key] = {
      method: 'GET',
      headers: { ...(current.headers ?? {}) },
      bodyType: 'json',
      body: '',
      formFields: {},
    }
  } else {
    props.userSync[key] = {
      method: current.method,
      headers: { ...(current.headers ?? {}) },
      bodyType: current.bodyType,
      body: current.body || '',
      formFields: { ...(current.formFields ?? {}) },
    }
  }
}
const requestMethods = [
  { value: 'GET', label: 'GET' },
  { value: 'POST', label: 'POST' },
]
const requestPanels = reactive<Record<InspectTarget, { headers: boolean; body: boolean }>>({
  groups: { headers: Object.keys(requestState.groups.headers ?? {}).length > 0, body: requestState.groups.method === 'POST' },
  roles: { headers: Object.keys(requestState.roles.headers ?? {}).length > 0, body: requestState.roles.method === 'POST' },
  users: { headers: Object.keys(requestState.users.headers ?? {}).length > 0, body: requestState.users.method === 'POST' },
})
type KeyValueRow = { _uid: number; name: string; value: string }
let nextRowUid = 1
function createKeyValueRow(name = '', value = ''): KeyValueRow {
  return { _uid: nextRowUid++, name, value }
}
const requestRows = reactive<Record<InspectTarget, { headers: KeyValueRow[]; formFields: KeyValueRow[] }>>({
  groups: { headers: entries(requestState.groups.headers), formFields: entries(requestState.groups.formFields) },
  roles: { headers: entries(requestState.roles.headers), formFields: entries(requestState.roles.formFields) },
  users: { headers: entries(requestState.users.headers), formFields: entries(requestState.users.formFields) },
})
for (const target of ['groups', 'roles', 'users'] as const) {
  watch(requestRows[target].headers, values => {
    requestState[target].headers = Object.fromEntries(values.map(row => [row.name, row.value]))
    syncEndpointRequest(target)
  }, { flush: 'sync' })
  watch(requestRows[target].formFields, values => {
    requestState[target].formFields = Object.fromEntries(values.map(row => [row.name, row.value]))
    syncEndpointRequest(target)
  }, { flush: 'sync' })
  watch(() => [requestState[target].method, requestState[target].bodyType, requestState[target].body], () => {
    syncEndpointRequest(target)
  }, { flush: 'sync' })
}
const extraPickerOpen = reactive<Record<string, boolean>>({})
const textCursors = reactive<Record<string, [number, number]>>({})

function onMethodChange(target: InspectTarget, method: unknown) {
  const next: UserSyncRequestMethod = method === 'POST' ? 'POST' : 'GET'
  requestState[target].method = next
  if (next === 'POST') requestPanels[target].body = true
}

function configuredHeaderCount(target: InspectTarget) {
  return requestRows[target].headers.filter(row => row.name.trim()).length
}

function rememberTextCursor(key: string, event: Event) {
  const input = event.target as HTMLInputElement | HTMLTextAreaElement | null
  if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
    textCursors[key] = [input.selectionStart, input.selectionEnd]
  }
}

function insertTokenAtCursor(current: string, key: string, variable: string): string {
  const token = `{${variable}}`
  const cursor = textCursors[key]
  if (cursor && cursor[0] >= 0 && cursor[1] <= current.length) {
    const next = `${current.slice(0, cursor[0])}${token}${current.slice(cursor[1])}`
    const pos = cursor[0] + token.length
    textCursors[key] = [pos, pos]
    return next
  }
  return `${current}${token}`
}

function insertRowVariable(target: InspectTarget, kind: 'headers' | 'formFields', row: KeyValueRow, variable: string) {
  const key = `${kind === 'headers' ? 'header' : 'form'}:${target}:${row._uid}`
  row.value = insertTokenAtCursor(row.value || '', key, variable)
  extraPickerOpen[key] = false
}

function removeRequestRow(target: InspectTarget, kind: 'headers' | 'formFields', index: number) {
  const [removed] = requestRows[target][kind].splice(index, 1)
  if (removed) {
    const key = `${kind === 'headers' ? 'header' : 'form'}:${target}:${removed._uid}`
    delete textCursors[key]
    delete extraPickerOpen[key]
  }
}

function removeVariableRow(source: Source, index: number) {
  const [removed] = rows[source].splice(index, 1)
  if (removed && source !== 'variables') {
    clearPathDraft(`export:${source}:${removed._uid}`)
  }
}

function insertBodyVariable(target: InspectTarget, variable: string) {
  const req = requestState[target]
  const key = `body:${target}`
  req.body = insertTokenAtCursor(req.body || '', key, variable)
  extraPickerOpen[key] = false
}

function jsonBodyValid(target: InspectTarget) {
  const body = requestState[target].body || ''
  return isUserSyncJsonBody(body, target === 'users' ? 'users' : 'list', props.userSync)
}

function formatJsonBody(target: InspectTarget) {
  const req = requestState[target]
  const raw = (req.body || '').trim()
  if (!raw) return
  try {
    const parsed = JSON.parse(replaceUnquotedNumericPlaceholders(raw))
    if (!raw.includes('{page}') && !raw.includes('{pageSize}')) {
      req.body = JSON.stringify(parsed, null, 2)
    } else {
      const pageSentinel = 9182736451
      const sizeSentinel = 9182736452
      let safe = ''
      let inString = false
      let escaped = false
      for (let i = 0; i < raw.length; i++) {
        const ch = raw[i]
        if (inString) {
          safe += ch
          if (escaped) escaped = false
          else if (ch === '\\') escaped = true
          else if (ch === '"') inString = false
          continue
        }
        if (ch === '"') {
          inString = true
          safe += ch
          continue
        }
        if (raw.startsWith('{page}', i)) {
          safe += String(pageSentinel)
          i += '{page}'.length - 1
        } else if (raw.startsWith('{pageSize}', i)) {
          safe += String(sizeSentinel)
          i += '{pageSize}'.length - 1
        } else {
          safe += ch
        }
      }
      req.body = JSON.stringify(JSON.parse(safe), null, 2)
        .replaceAll(String(pageSentinel), '{page}')
        .replaceAll(String(sizeSentinel), '{pageSize}')
    }
  } catch {
    onlyMessage(t('ScimConfig.formatJsonError'), 'warning')
  }
}

function requestRules(target: InspectTarget) {
  const kind = target === 'users' ? 'users' : 'list'
  return [{
    async validator() {
      const req = requestState[target]
      for (const row of requestRows[target].headers) {
        const key = row.name.trim()
        const value = row.value ?? ''
        if (!key && !value.trim()) continue
        if (!isUserSyncHeaderName(key, props.userSync) || /[\r\n]/.test(value)) {
          throw new Error(t('ScimConfig.invalidHeader'))
        }
        if (!hasOnlyAllowedVariables(value, kind, props.userSync)) {
          throw new Error(t('ScimConfig.invalidHeader'))
        }
      }
      if (req.method !== 'POST') return
      if (req.bodyType === 'form') {
        for (const row of requestRows[target].formFields) {
          const key = row.name.trim()
          const value = row.value ?? ''
          if (!key && !value.trim()) continue
          if (!key || !hasOnlyAllowedVariables(value, kind, props.userSync)) {
            throw new Error(t('ScimConfig.invalidFormField'))
          }
        }
        return
      }
      if ((req.body || '').trim() && !isUserSyncJsonBody(req.body || '', kind, props.userSync)) {
        throw new Error(t('ScimConfig.invalidBody'))
      }
    },
  }]
}
const panels = reactive<Record<InspectTarget, string[]>>({ groups: [], roles: [], users: [] })
for (const { target, fields } of endpoints) {
  if (fields.some(([key]) => props.userSync.mapping[key]?.trim())) panels[target] = ['mapping']
}

function entries(variables?: Record<string, string>): KeyValueRow[] {
  return Object.entries(variables ?? {}).map(([name, value]) => createKeyValueRow(name, value))
}
const rows = reactive({
  variables: entries(props.userSync.variables),
  groupVariables: entries(props.userSync.mapping.groupVariables),
  roleVariables: entries(props.userSync.mapping.roleVariables),
})
type Source = keyof typeof rows
for (const source of Object.keys(rows) as Source[]) {
  watch(rows[source], values => {
    const map = Object.fromEntries(values.map(row => [row.name, row.value]))
    if (source === 'variables') props.userSync.variables = map
    else props.userSync.mapping[source] = map
  }, { flush: 'sync' })
}
watch(() => props.userSync.fetchGroups, enabled => {
  if (!enabled && rows.groupVariables.length) rows.groupVariables.splice(0)
}, { flush: 'sync' })
watch(() => props.userSync.fetchRoles, enabled => {
  if (!enabled && rows.roleVariables.length) rows.roleVariables.splice(0)
}, { flush: 'sync' })
function variableRules(source: Source) {
  return [{ async validator() {
    const active = [
      ...rows.variables,
      ...(props.userSync.fetchGroups ? rows.groupVariables : []),
      ...(props.userSync.fetchRoles ? rows.roleVariables : []),
    ]
    const names = (source === 'variables' ? rows.variables : active).map(row => row.name)
    if (rows[source].some(row => !validVariableNames([row.name]) || names.filter(name => name === row.name).length > 1 || !row.value.trim())) {
      throw new Error(t('ScimConfig.invalidVariable'))
    }
  } }]
}

const results = reactive<Partial<Record<InspectTarget, InspectResult>>>({})
const loading = reactive<Partial<Record<InspectTarget, boolean>>>({})
const errors = reactive<Partial<Record<InspectTarget, string>>>({})
const choices = computed(() => {
  const mapping = props.userSync.mapping
  return {
    groups: inspectFields(results.groups, mapping.groupsListPath),
    roles: inspectFields(results.roles, mapping.rolesListPath),
    users: inspectFields(results.users, mapping.usersListPath, mapping.activeField),
  }
})
const samples = computed(() => {
  const values: [string, string][] = []
  for (const { target, toggle, exports } of endpoints) {
    if (!toggle || !props.userSync[toggle]) continue
    for (const row of rows[exports]) values.push([row.name, choices.value[target].example(row.value)])
  }
  return Object.fromEntries(values.filter(([name, value]) => name && value))
})

function toggleMapping(target: InspectTarget) {
  panels[target] = panels[target].length ? [] : ['mapping']
}

const examples = computed(() => new Map(Object.entries({ ...props.userSync.variables, ...samples.value })))
const staticPanel = ref<string[]>(rows.variables.length ? ['variables'] : [])
const staticVariablesHeader = computed(() => rows.variables.length
  ? `${t('ScimConfig.staticVariables')} (${rows.variables.length})`
  : t('ScimConfig.staticVariables'))
const pickerOpen = reactive<Record<InspectTarget, boolean>>({ groups: false, roles: false, users: false })
const urlCursors = reactive<Partial<Record<typeof endpoints[number]['url'], [number, number]>>>({})

function variableSources(target: InspectTarget) {
  const users = target === 'users'
  const names = (variables?: Record<string, string>) => Object.keys(variables ?? {}).filter(name => validVariableNames([name]))
  return [
    { label: 'fromGroups', names: users && props.userSync.fetchGroups ? names(props.userSync.mapping.groupVariables) : [] },
    { label: 'fromRoles', names: users && props.userSync.fetchRoles ? names(props.userSync.mapping.roleVariables) : [] },
    { label: 'staticVariables', names: names(props.userSync.variables) },
    { label: users ? 'paging' : 'listPaging', names: users ? userVariables : listVariables },
  ].filter(source => source.names.length)
}

function variableDetail(name: string) {
  if (name === 'page') return t('ScimConfig.varDescPage')
  if (name === 'pageSize') return t('ScimConfig.varDescPageSize')
  if (name === 'keyword') return t('ScimConfig.varDescKeyword')
  return examples.value.get(name) || ''
}

function rememberCursor(url: typeof endpoints[number]['url'], event: Event) {
  const input = event.target as HTMLInputElement | null
  if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
    urlCursors[url] = [input.selectionStart, input.selectionEnd]
  }
}

function insertUrlVariable(url: typeof endpoints[number]['url'], variable: string, target?: InspectTarget) {
  const current = props.userSync[url] || ''
  const token = `{${variable}}`
  const cursor = urlCursors[url]
  if (cursor && cursor[0] >= 0 && cursor[1] <= current.length) {
    props.userSync[url] = `${current.slice(0, cursor[0])}${token}${current.slice(cursor[1])}`
    const next = cursor[0] + token.length
    urlCursors[url] = [next, next]
  } else {
    props.userSync[url] = `${current}${token}`
  }
  if (target) pickerOpen[target] = false
}

function quickAddStaticVariable(target: InspectTarget) {
  pickerOpen[target] = false
  staticPanel.value = ['variables']
  rows.variables.push(createKeyValueRow())
  emit('step-change', 'connection')
}

const systemPreviewValues: Record<string, string> = { page: '1', pageSize: '50', keyword: 'zhangsan' }
function resolvePreviewText(raw: string, allowed: Set<string>, missing: string[]): string {
  return raw.replace(/\{([^}]+)\}/g, (full, name: string) => {
    if (!allowed.has(name)) {
      if (!missing.includes(name)) missing.push(name)
      return full
    }
    const sample = examples.value.get(name)?.trim()
    if (sample) return sample
    if (Object.prototype.hasOwnProperty.call(systemPreviewValues, name)) return systemPreviewValues[name]
    return full
  })
}

function requestPreview(target: InspectTarget, url: typeof endpoints[number]['url']) {
  const req = requestState[target]
  const rawUrl = (props.userSync[url] || '').trim()
  const activeHeaders = requestRows[target].headers.filter(row => row.name.trim())
  const isPost = req.method === 'POST'
  const activeForm = isPost && req.bodyType === 'form'
    ? requestRows[target].formFields.filter(row => row.name.trim())
    : []
  const rawBody = isPost && req.bodyType === 'json' ? (req.body || '').trim() : ''
  const hasAny = rawUrl.includes('{') || activeHeaders.length > 0 || Boolean(rawBody) || activeForm.length > 0
  if (!hasAny) return null
  const allowed = new Set(variableSources(target).flatMap(source => source.names))
  const missing: string[] = []
  const resolvedUrl = resolvePreviewText(rawUrl, allowed, missing)
  const headersText = activeHeaders.length
    ? activeHeaders.map(row => `${row.name.trim()}: ${resolvePreviewText(row.value || '', allowed, missing)}`).join('  |  ')
    : ''
  let bodyText = ''
  if (rawBody) {
    bodyText = resolvePreviewText(rawBody, allowed, missing)
  } else if (activeForm.length) {
    bodyText = activeForm
      .map(row => `${encodeURIComponent(row.name.trim())}=${encodeURIComponent(resolvePreviewText(row.value || '', allowed, missing))}`)
      .join('&')
  }
  const resolved = isPost || activeHeaders.length ? `${req.method} ${resolvedUrl}` : resolvedUrl
  return {
    resolved,
    headersText,
    bodyText,
    missingText: missing.map(name => `{${name}}`).join(t('ScimConfig.listSeparator')),
  }
}

const listPathKeys: Record<InspectTarget, 'groupsListPath' | 'rolesListPath' | 'usersListPath'> = {
  groups: 'groupsListPath',
  roles: 'rolesListPath',
  users: 'usersListPath',
}
const pathDrafts = reactive<Record<string, string>>({})
function clearPathDraft(draftKey: string) {
  delete pathDrafts[draftKey]
}
function applyFullFieldInput(target: InspectTarget, raw: string, draftKey: string, assign: (fieldPath: string) => void) {
  const value = typeof raw === 'string' ? raw : ''
  pathDrafts[draftKey] = value
  if (value.endsWith('.')) return
  const listKey = listPathKeys[target]
  const parsed = splitFullFieldPath(value, props.userSync.mapping[listKey] || '', results[target])
  if (parsed.listPath !== (props.userSync.mapping[listKey] || '')) {
    props.userSync.mapping[listKey] = parsed.listPath
  }
  assign(parsed.fieldPath)
}
function externalIdDisplayValue() {
  const draftKey = 'users:externalIdField'
  if (Object.prototype.hasOwnProperty.call(pathDrafts, draftKey)) return pathDrafts[draftKey]
  return formatFullFieldPath(props.userSync.mapping.usersListPath || '', props.userSync.externalIdField || '')
}
function onExternalIdPathChange(value: string) {
  applyFullFieldInput('users', value, 'users:externalIdField', fieldPath => {
    props.userSync.externalIdField = fieldPath
  })
}
function mappingDisplayValue(
  target: InspectTarget,
  key: typeof endpoints[number]['fields'][number][0],
  options: typeof endpoints[number]['fields'][number][2],
) {
  if (options !== 'fields') return props.userSync.mapping[key]
  const draftKey = `${target}:${key}`
  if (Object.prototype.hasOwnProperty.call(pathDrafts, draftKey)) return pathDrafts[draftKey]
  return formatFullFieldPath(props.userSync.mapping[listPathKeys[target]] || '', props.userSync.mapping[key] || '')
}
function onMappingFieldChange(
  target: InspectTarget,
  key: typeof endpoints[number]['fields'][number][0],
  options: typeof endpoints[number]['fields'][number][2],
  value: string,
) {
  if (options !== 'fields') {
    props.userSync.mapping[key] = typeof value === 'string' ? value : ''
    return
  }
  applyFullFieldInput(target, value, `${target}:${key}`, fieldPath => {
    props.userSync.mapping[key] = fieldPath
  })
}
function exportFieldDisplayValue(target: InspectTarget, exportsKey: 'groupVariables' | 'roleVariables', uid: number, value: string) {
  const draftKey = `export:${exportsKey}:${uid}`
  if (Object.prototype.hasOwnProperty.call(pathDrafts, draftKey)) return pathDrafts[draftKey]
  return formatFullFieldPath(props.userSync.mapping[listPathKeys[target]] || '', value || '')
}
function onExportFieldChange(
  target: InspectTarget,
  exportsKey: 'groupVariables' | 'roleVariables',
  row: KeyValueRow,
  value: string,
) {
  applyFullFieldInput(target, value, `export:${exportsKey}:${row._uid}`, fieldPath => {
    row.value = fieldPath
  })
}

function pendingAutoFill(target: InspectTarget): [SuggestedMappingKey, string][] {
  const suggestions = suggestMappings(target, results[target], props.userSync.mapping[listPathKeys[target]] || '')
  const pending: [SuggestedMappingKey, string][] = []
  for (const key of Object.keys(suggestions) as SuggestedMappingKey[]) {
    const value = suggestions[key]
    const current = key === 'externalIdField' ? props.userSync.externalIdField : props.userSync.mapping[key]
    if (!current?.trim() && value) pending.push([key, value])
  }
  return pending
}
function autoFillCount(target: InspectTarget) {
  return pendingAutoFill(target).length
}
function applyAutoFill(target: InspectTarget) {
  for (const [key, value] of pendingAutoFill(target)) {
    if (key === 'externalIdField') {
      props.userSync.externalIdField = value
      clearPathDraft('users:externalIdField')
    } else {
      props.userSync.mapping[key] = value
      clearPathDraft(`${target}:${key}`)
    }
  }
}

function configuredMappingChips(target: InspectTarget) {
  const section = endpoints.find(item => item.target === target)
  if (!section) return []
  const listPath = props.userSync.mapping[listPathKeys[target]] || ''
  return section.fields
    .map(([key, , options]) => {
      const raw = props.userSync.mapping[key]?.trim() || ''
      const value = options === 'fields' ? formatFullFieldPath(listPath, raw) : raw
      return { key, label: t(`ScimConfig.${key}`), value }
    })
    .filter(item => Boolean(item.value))
}

function quickExportCandidates(target: InspectTarget, exportsKey: 'groupVariables' | 'roleVariables') {
  const listPath = props.userSync.mapping[listPathKeys[target]] || ''
  const used = new Set(rows[exportsKey].map(row => formatFullFieldPath(listPath, row.value.trim())))
  return choices.value[target].fullFields
    .filter(option => option.value && !used.has(option.value))
    .slice(0, 6)
    .map(option => ({ path: option.value, sample: choices.value[target].example(option.value) }))
}

function quickExportField(target: InspectTarget, exportsKey: 'groupVariables' | 'roleVariables', fullPath: string) {
  const existing = new Set([
    ...rows.variables.map(row => row.name),
    ...rows.groupVariables.map(row => row.name),
    ...rows.roleVariables.map(row => row.name),
    ...userVariables,
  ])
  const listKey = listPathKeys[target]
  const parsed = splitFullFieldPath(fullPath, props.userSync.mapping[listKey] || '', results[target])
  if (parsed.listPath !== (props.userSync.mapping[listKey] || '')) {
    props.userSync.mapping[listKey] = parsed.listPath
  }
  const baseRaw = parsed.fieldPath.split('.').pop()?.replace(/[^A-Za-z0-9_]/g, '') || 'field'
  const base = /^[A-Za-z]/.test(baseRaw) ? baseRaw : `v_${baseRaw}`
  let name = base
  let index = 2
  while (existing.has(name)) name = `${base}${index++}`
  rows[exportsKey].push(createKeyValueRow(name, parsed.fieldPath))
}
const reuse = computed(() => props.userSync.authType === USER_SYNC_AUTH_TYPE.reuseSso)
const reuseDisabled = computed(() => props.sso.method === 'oidc' && props.sso.authenticationMethod === 'none')
const oauth = computed(() => props.userSync.authType === USER_SYNC_AUTH_TYPE.clientCredentials)
const queryToken = computed(() => props.userSync.authType === USER_SYNC_AUTH_TYPE.queryToken)
const namedToken = computed(() => queryToken.value || props.userSync.authType === USER_SYNC_AUTH_TYPE.headerToken)
const keepSecret = computed(() => canKeepUserSyncSecret(props.userSync, props.saved))
const authTypes = computed(() => [
  { value: USER_SYNC_AUTH_TYPE.reuseSso, label: t('ScimConfig.reuseSso'), disabled: reuseDisabled.value },
  { value: USER_SYNC_AUTH_TYPE.clientCredentials, label: t('ScimConfig.clientCredentials') },
  { value: USER_SYNC_AUTH_TYPE.bearerToken, label: t('ScimConfig.bearerToken') },
  { value: USER_SYNC_AUTH_TYPE.queryToken, label: t('ScimConfig.queryToken') },
  { value: USER_SYNC_AUTH_TYPE.headerToken, label: t('ScimConfig.headerToken') },
])
const idFields = ['id', 'externalId', 'userName'].map(value => ({ value, label: value }))
const queryModes = computed(() => [
  { value: USER_SYNC_QUERY_MODE.listAndSearch, label: t('ScimConfig.listAndSearch') },
  { value: USER_SYNC_QUERY_MODE.exactLookup, label: t('ScimConfig.exactLookup') },
])
const currentQueryModeLabel = computed(() =>
  queryModes.value.find(item => item.value === props.userSync.queryMode)?.label || t('ScimConfig.listAndSearch'))
const syncNodeReady = computed<Record<SyncNodeKey, boolean>>(() => {
  const hasSecret = Boolean(props.userSync.clientSecret?.trim() || keepSecret.value)
  const connection = reuse.value
    ? true
    : oauth.value
      ? Boolean(props.userSync.tokenUrl.trim() && props.userSync.clientId.trim() && hasSecret)
      : namedToken.value
        ? Boolean(props.userSync.tokenParamName.trim() && hasSecret)
        : hasSecret
  const groups = !props.userSync.fetchGroups || Boolean(props.userSync.groupsUrl.trim())
  const roles = !props.userSync.fetchRoles || Boolean(props.userSync.rolesUrl.trim())
  const users = Boolean(props.userSync.usersUrl.trim())
  return { connection, groups, roles, users }
})
const connectionSummary = computed(() => {
  const authLabel = authTypes.value.find(item => item.value === props.userSync.authType)?.label || props.userSync.authType
  const parts = [authLabel]
  if (namedToken.value && props.userSync.tokenParamName.trim()) parts.push(props.userSync.tokenParamName.trim())
  if (!reuse.value) {
    parts.push(t((props.userSync.clientSecret?.trim() || keepSecret.value) ? 'ThirdPartyLogin.summarySecretReady' : 'ThirdPartyLogin.summarySecretEmpty'))
  }
  const varCount = rows.variables.filter(row => row.name.trim()).length
  if (varCount) parts.push(t('ScimConfig.summaryVarsCount', { count: varCount }))
  return parts.join(' · ')
})
function endpointSummary(target: InspectTarget): string {
  const section = endpoints.find(item => item.target === target)!
  if (section.toggle && !props.userSync[section.toggle]) {
    return t('ScimConfig.summaryDisabledOptional')
  }
  const url = (props.userSync[section.url] || '').trim()
  if (!url) return t('ScimConfig.summaryUnconfigured')
  const req = requestState[target]
  const parts = [`${req.method} ${url}`]
  const headerCount = configuredHeaderCount(target)
  if (headerCount) parts.push(t('ScimConfig.summaryHeadersCount', { count: headerCount }))
  if (req.method === 'POST') {
    parts.push(t(req.bodyType === 'form' ? 'ScimConfig.bodyTypeForm' : 'ScimConfig.bodyTypeJson'))
  }
  if (section.exports) {
    const exported = rows[section.exports].map(r => r.name.trim()).filter(Boolean)
    if (exported.length) parts.push(t('ScimConfig.summaryExports', { vars: exported.map(n => `{${n}}`).join(', ') }))
  }
  return parts.join(' · ')
}
const requiredRules = computed(() => [{ required: true, whitespace: true, message: t('ThirdPartyLogin.required') }])
const tokenNameRules = computed(() => [...requiredRules.value, {
  async validator(_rule: unknown, value: string) {
    if (value?.trim() && !isUserSyncTokenName(value, !queryToken.value)) throw new Error(t('ScimConfig.invalidTokenName'))
  },
}])
const urlRules = (kind: 'users' | 'list' | 'token') => computed(() => [...requiredRules.value, {
  async validator(_rule: unknown, value: string) {
    if (!value?.trim()) return
    if (!isUserSyncUrl(value, kind, props.userSync)) throw new Error(t('ScimConfig.invalidUrl'))
    if (kind !== 'users') return
    const missing = missingUserSyncDimension(props.userSync)
    if (missing) throw new Error(t(missing === 'groupId' ? 'ScimConfig.groupRequired' : 'ScimConfig.roleRequired'))
  },
}])
const usersRules = urlRules('users')
const listRules = urlRules('list')
const tokenUrlRules = urlRules('token')
const keepSecretRules = [{
  async validator(_rule: unknown, value: string) {
    if (value && !value.trim()) throw new Error(t('ThirdPartyLogin.secretBlankInvalid'))
  },
}]

watch(() => props.userSync.authType, () => {
  delete props.userSync.clientSecret
  props.userSync.tokenParamName = ''
}, { flush: 'sync' })
watch(keepSecret, keep => {
  props.userSync.hasSecret = keep
}, { flush: 'sync' })
watch(reuseDisabled, disabled => {
  if (disabled && reuse.value) props.userSync.authType = USER_SYNC_AUTH_TYPE.clientCredentials
}, { immediate: true })

const testing = ref(false)
const preview = ref<Pick<ThirdPartyUserSyncTestResult,
  'supportsGroups' | 'groups' | 'supportsRoles' | 'roles' | 'error'> & {
  usersConnected: boolean
  samples: ReturnType<typeof userSyncSamples>
}>()
const previewType = computed(() => {
  const result = preview.value
  if (!result?.usersConnected) return 'error'
  if (props.userSync.fetchGroups && !result.supportsGroups) return 'warning'
  if (props.userSync.fetchRoles && !result.supportsRoles) return 'warning'
  return 'success'
})
const hasPreviewDescription = computed(() => {
  const result = preview.value
  if (!result) return false
  const hasGroup = props.userSync.fetchGroups && (!result.supportsGroups || !!result.groups?.length)
  const hasRole = props.userSync.fetchRoles && (!result.supportsRoles || !!result.roles?.length)
  return !!result.error || hasGroup || hasRole
})
const sampleColumns = computed(() => [
  { dataIndex: 'externalUserId', title: t('ScimConfig.bindingKey'), width: '24%', ellipsis: true },
  { dataIndex: 'displayName', title: t('ScimConfig.displayName'), width: 110, ellipsis: true },
  { dataIndex: 'username', title: t('ScimConfig.username'), ellipsis: true },
  { dataIndex: 'departmentNames', title: t('ScimConfig.groups'), width: 130, ellipsis: true },
  { dataIndex: 'email', title: t('ScimConfig.email'), width: '20%', ellipsis: true },
  { dataIndex: 'active', title: t('ThirdPartyLogin.status'), width: 80 },
])
const sampleRows = computed(() => preview.value?.samples.map((sample, key) => ({ ...sample, key })))
let revision = 0
function resetPreview() {
  revision++
  preview.value = undefined
  testing.value = false
}
watch(() => [props.userSync, props.appId, props.testConnection, reuse.value && props.sso], resetPreview, { deep: true })
onBeforeUnmount(resetPreview)

function authFields(keep = false) {
  const fields = ['variables']
  if (!reuse.value && !keep) fields.push('clientSecret')
  if (namedToken.value) fields.push('tokenParamName')
  if (oauth.value) fields.push('tokenUrl', 'clientId')
  return fields.map(field => ['userSync', field])
}

const inspections = { groups: 0, roles: 0, users: 0 }
function clearInspection(target: InspectTarget) {
  inspections[target]++
  delete results[target]
  delete errors[target]
  loading[target] = false
}
for (const { target, url, request, toggle } of endpoints) {
  watch(() => [props.appId, props.userSync.enabled, props.userSync[url], props.userSync[request], toggle && props.userSync[toggle],
    props.userSync.authType, props.userSync.clientId, props.userSync.clientSecret, props.userSync.tokenUrl,
    props.userSync.tokenParamName, props.userSync.scope, props.userSync.variables, reuse.value && props.sso], () => {
    clearInspection(target)
    if (toggle) clearInspection('users')
  }, { deep: true })
  onBeforeUnmount(() => clearInspection(target))
}
watch(() => JSON.stringify(samples.value), () => clearInspection('users'))

function reportValidationError(error: unknown) {
  const payload = error as { errorFields?: { name?: (string | number)[]; errors?: string[] }[]; outOfDate?: boolean } | undefined
  const errorFields = (payload?.errorFields ?? [])
    .filter((field): field is FieldError => Array.isArray(field.name) && Array.isArray(field.errors))
  if (errorFields.length) emit('validation-error', { errorFields, outOfDate: Boolean(payload?.outOfDate) })
}

async function inspect(target: InspectTarget) {
  if (!props.form || loading[target]) return
  clearInspection(target)
  const request = inspections[target]
  loading[target] = true
  const config = userSyncPayload(props.userSync, props.saved)
  const sampleVariables = target === 'users' ? samples.value : undefined
  const keep = !props.userSync.clientSecret && canKeepUserSyncSecret(config, props.saved, target, sampleVariables)
  config.hasSecret = !!config.clientSecret || keep
  const fields = authFields(keep)
  fields.push(['userSync', `${target}Url`], ['userSync', `${target}Request`])
  if (target === 'users') fields.push(['userSync', 'mapping', 'groupVariables'], ['userSync', 'mapping', 'roleVariables'])
  try {
    await props.form.validateFields(fields)
  } catch (error: unknown) {
    if (request === inspections[target]) {
      loading[target] = false
      reportValidationError(error)
    }
    return
  }
  if (request !== inspections[target]) return
  try {
    const result = await props.inspectEndpoint(props.appId, target, config, reuse.value ? props.sso : undefined, sampleVariables)
    if (request !== inspections[target]) return
    if (!result.connected) errors[target] = result.error || t('ScimConfig.inspectFailed')
    else {
      results[target] = result
      lastInspectedTarget.value = target
      asideTab.value = 'verify'
      panels[target] = ['mapping']
    }
  } catch {
    if (request === inspections[target]) errors[target] = t('ScimConfig.inspectFailed')
  } finally {
    if (request === inspections[target]) loading[target] = false
  }
}

async function test() {
  if (!props.form || !props.testConnection || testing.value) return
  resetPreview()
  const request = revision
  testing.value = true
  const fields = [...authFields(), ['userSync', 'usersUrl'], ['userSync', 'usersRequest']]
  if (props.userSync.fetchGroups) fields.push(['userSync', 'groupsUrl'], ['userSync', 'groupsRequest'], ['userSync', 'mapping', 'groupVariables'])
  if (props.userSync.fetchRoles) fields.push(['userSync', 'rolesUrl'], ['userSync', 'rolesRequest'], ['userSync', 'mapping', 'roleVariables'])
  try {
    await props.form.validateFields(fields)
  } catch (error: unknown) {
    if (request === revision) {
      testing.value = false
      reportValidationError(error)
    }
    return
  }
  if (request !== revision) return
  try {
    const config = userSyncPayload(props.userSync, props.saved)
    const result = await props.testConnection(props.appId, config, reuse.value ? props.sso : undefined)
    if (request !== revision) return
    preview.value = {
      error: result.error,
      usersConnected: result.usersConnected ?? result.connected,
      supportsGroups: result.supportsGroups, groups: result.groups,
      supportsRoles: result.supportsRoles, roles: result.roles,
      samples: userSyncSamples(result.samples, config.externalIdField),
    }
  } catch {
    if (request === revision) preview.value = { usersConnected: false, supportsGroups: false, samples: [] }
  } finally {
    if (request === revision) testing.value = false
  }
}
</script>

<style scoped lang="less">
.sync-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(20rem, 1fr);
  grid-template-rows: minmax(0, 1fr);
  flex: 1 1 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.sync-workspace__left {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  height: 100%;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: var(--space-3) var(--space-4) var(--space-5) 0;
}

.sync-master-card {
  flex-shrink: 0;
  padding: 13px 16px;
  border-radius: var(--shell-radius-content, 24px);
  border: 1px solid var(--shell-border, var(--line));
  background: var(--bg-2, var(--bg));
}

.sync-node {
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

.sync-node__head {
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

.sync-node__left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

.sync-node__index {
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

.sync-node.is-ready .sync-node__index {
  background: var(--ok-bg, #ecfdf3);
  color: var(--success, #067647);
}

.sync-node.is-error .sync-node__index {
  background: var(--err-bg, #fef2f2);
  color: var(--danger, #b91c1c);
}

.sync-node__copy {
  min-width: 0;
}

.sync-node__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.sync-node__summary {
  margin-top: 2px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sync-node__action {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: var(--shell-control-bg);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
}

.sync-node.is-open .sync-node__action {
  background: var(--ink-1);
  color: var(--bg);
}

.sync-node__body {
  padding: 16px;
  border-top: 1px solid var(--line);
  background: var(--bg-2, var(--bg));
}

.sync-aside {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  height: 100%;
  min-height: 0;
  padding: var(--space-3) 0 var(--space-4) var(--space-4);
  border-left: 1px solid var(--line);
  overflow: auto;
}

.sync-aside__tabs {
  flex-shrink: 0;
  display: inline-flex;
  align-self: flex-start;
  padding: 3px;
  border-radius: 999px;
  background: var(--shell-control-bg);
  gap: 2px;
}

.sync-aside__tab {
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

.sync-aside__verify {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.sync-aside-card {
  flex-shrink: 0;
  padding: 14px 16px;
  border-radius: var(--shell-radius-content, 24px);
  border: 1px solid var(--shell-border, var(--line));
  background: var(--shell-surface-solid, var(--bg));
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sync-aside-card__empty {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.6;
}

.sync-aside__guide {
  flex: 1;
  min-height: 0;
}

.preview-error {
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.user-sync-fields {
  container-type: inline-size;
}

.full-width {
  grid-column: 1 / -1;
}

.user-sync-fields,
.user-sync-options,
.sync-row,
.variable-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: var(--space-4);
}

.user-sync-fields > *, .user-sync-options > *, .sync-row > *, .variable-row > * {
  min-width: 0;
}

.sync-row {
  grid-template-columns: minmax(0, 1fr);
  row-gap: var(--space-3);
}

.sync-row__toggle {
  margin-bottom: 0;
}

.endpoint-url-item {
  margin-bottom: var(--space-2);
}

.endpoint-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);

  :deep(.ant-input-group-wrapper) {
    flex: 1;
    min-width: 0;
  }
}

.endpoint-method-select {
  width: 84px;
  flex-shrink: 0;
}

.endpoint-method-select--post :deep(.ant-select-selection-item),
.endpoint-method-select--get :deep(.ant-select-selection-item) {
  color: var(--ink-1);
  font-weight: 600;
}

.request-pills-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: 0;
}

.request-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  cursor: pointer;

  &:hover {
    color: var(--ink-1);
    border-color: var(--shell-border);
  }

  &.is-open {
    color: var(--ink-1);
    background: var(--shell-control-bg);
    border-color: var(--ink-1);
    font-weight: 500;
  }
}

.request-pill__count {
  padding: 0 5px;
  border-radius: 999px;
  background: var(--bg);
  border: 1px solid var(--line);
  color: var(--text-color-secondary);
  font-size: 11px;
  line-height: 16px;
}

.request-pill.is-open .request-pill__count {
  color: var(--ink-1);
  border-color: var(--shell-border);
}

.request-body-type {
  :deep(.ant-radio-button-wrapper) {
    color: var(--text-color-secondary);
  }

  :deep(.ant-radio-button-wrapper:hover) {
    color: var(--ink-1);
  }

  :deep(.ant-radio-button-wrapper-checked) {
    color: var(--ink-1);
    background: var(--shell-control-bg);
    border-color: var(--ink-1);
  }

  :deep(.ant-radio-button-wrapper-checked::before) {
    background-color: var(--ink-1);
  }
}

.request-config-item {
  margin-top: 0;
  margin-bottom: var(--space-3);
}

.request-sub-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.request-sub-panel {
  padding: var(--space-3);
  border: 1px solid var(--shell-border, var(--line));
  border-radius: var(--shell-radius-popover, 16px);
  background: var(--bg);
}

.request-sub-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.request-sub-panel__title-group,
.request-sub-panel__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.request-sub-panel__title {
  color: var(--text-color);
  font-size: var(--fs-12);
  font-weight: 600;
}

.request-sub-panel__empty {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.request-var-input {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}

.request-var-btn {
  flex-shrink: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.request-json-textarea {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: var(--fs-12);
}

.request-json-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-1);
  font-size: var(--fs-12);
}

.request-json-status__ok {
  color: var(--text-color-secondary);
}

.request-json-status__err {
  color: var(--danger);
}

.request-json-status__hint {
  color: var(--text-color-secondary);
}

.variable-row {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.endpoint-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

.endpoint-config {
  min-width: 0;
}

.sample-json {
  margin: 0;
  padding: var(--space-3);
  max-height: 26rem;
  overflow: auto;
  font-size: var(--fs-12);
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.field-option-tag {
  margin-inline-end: 0;
}

@container (max-width: 32rem) {
  .sync-row {
    grid-template-columns: 1fr;
  }

  .variable-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .endpoint-row {
    flex-wrap: wrap;
  }
}

.form-help {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  margin-top: var(--space-1);
}

.sync-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.panel-block {
  padding: 0;
}

.panel-block--spaced {
  margin-top: var(--space-5);
  padding-top: var(--space-5);
  border-top: 1px solid var(--line);
}

.panel-block__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.panel-block__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.no-bottom {
  margin-bottom: 0;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.setting-row__copy {
  min-width: 0;
}

.setting-row__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.setting-row__desc {
  margin-top: 2px;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
}

.setting-row__actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  flex-shrink: 0;
}

.setting-row__form-item {
  width: 100%;
  margin-bottom: 0;
}

.setting-row__control {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.setting-row__state {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.mapping-strip {
  margin-top: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
}

.mapping-strip__toggle {
  flex-shrink: 0;
}

.mapping-strip__body {
  margin-top: var(--space-3);
}

.exports-block {
  margin-top: var(--space-3);
  margin-bottom: 0;
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
}

.preview-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-2);
}

.preview-header__title {
  color: var(--text-color);
  font-size: var(--fs-14);
  font-weight: 600;
}

.smart-match-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  margin-bottom: var(--space-3);
  border-radius: var(--r-2);
  border: 1px solid var(--shell-border);
  background: var(--shell-control-bg);
}

.smart-match-bar__text {
  color: var(--text-color);
  font-size: var(--fs-13);
  font-weight: 500;
}

.field-option-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.field-option-sample {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quick-export-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-2);
}

.quick-export-bar__label {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.quick-export-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 2px var(--space-2);
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: var(--bg);
  color: var(--text-color);
  font-size: var(--fs-12);
  cursor: pointer;
  transition: border-color var(--duration-fast) ease, background-color var(--duration-fast) ease;

  &:hover {
    border-color: var(--ink-1);
    background: var(--shell-control-bg);
  }
}

.quick-export-chip__sample {
  color: var(--text-color-secondary);
  max-width: 10rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.variable-picker-trigger {
  flex-shrink: 0;
}

.variable-picker {
  width: 280px;
  max-width: 80vw;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.variable-picker__group {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.variable-picker__title {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  font-weight: 500;
}

.variable-picker__items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.variable-picker__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-1) var(--space-2);
  border: 0;
  border-radius: var(--r-2);
  background: transparent;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--bg-hover);
  }
}

.variable-picker__token {
  color: var(--ink-1);
  font-size: var(--fs-12);
  font-weight: 600;
}

.variable-picker__meta {
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.variable-picker__footer {
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
}

.rule-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}

.rule-summary__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1);
}

.rule-summary__item strong {
  font-weight: 500;
  color: var(--text-color);
}

.rule-summary__dot {
  color: var(--text-color-disabled);
}

.rule-summary__muted {
  color: var(--text-color-secondary);
}

.url-preview {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin-top: var(--space-2);
  padding: 0;
  font-size: var(--fs-12);
}

.url-preview__line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1);
}

.url-preview__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.url-preview__pre {
  margin: 0;
  padding: var(--space-2);
  border-radius: var(--r-2);
  border: 1px solid var(--line);
  background: var(--bg);
  color: var(--text-color);
  font-size: var(--fs-12);
  overflow-x: auto;
  white-space: pre-wrap;
}

.url-preview__label {
  color: var(--text-color-secondary);
  flex-shrink: 0;
}

.url-preview__value {
  color: var(--text-color);
  overflow-wrap: anywhere;
}

.url-preview__warning {
  color: var(--danger);
}

.detected-path-bar {
  margin-bottom: var(--space-3);
}

.exports-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--shell-radius-popover, 16px);
  border: 1px dashed var(--line);
  background: var(--bg);
}

.exports-empty__hint {
  flex: 1;
  min-width: 12rem;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  line-height: 1.5;
}

.mapping.ant-collapse-ghost {
  margin-bottom: var(--space-2);
  overflow-wrap: anywhere;

  :deep(.ant-collapse-item > .ant-collapse-header) {
    padding-inline: 0;
  }

  :deep(.ant-collapse-content > .ant-collapse-content-box) {
    padding-inline: 0;
  }
}

.mapping-hint {
  margin-bottom: var(--space-3);
}

.sample-limit-hint {
  margin-top: var(--space-3);
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.user-sync-preview,
.user-sync-samples {
  margin-top: var(--space-2);
  min-width: 0;
}

.user-sync-preview,
.user-sync-preview .ant-tag {
  white-space: normal;
  overflow-wrap: anywhere;
}

.user-sync-samples strong {
  color: var(--ink-1);
  overflow-wrap: anywhere;
}
</style>
