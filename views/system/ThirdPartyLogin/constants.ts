export const THIRD_PARTY_PERMISSION = {
  base: 'system/ThirdPartyLogin',
  save: 'system/ThirdPartyLogin:save',
  delete: 'system/ThirdPartyLogin:delete',
  userAdd: 'system/User:add',
} as const

export const THIRD_PARTY_ROUTE = {
  list: 'system/ThirdPartyLogin',
  save: 'system/ThirdPartyLogin/Save',
  user: 'system/User',
  userSync: 'system/User/Sync',
} as const

export const DOCUMENT_HELP_CODE = 'system/ThirdPartyLogin' as const

export const USER_SYNC_AUTH_TYPE = {
  reuseSso: 'reuse_sso_credentials',
  clientCredentials: 'oauth2_client_credentials',
  bearerToken: 'bearer_token',
  queryToken: 'query_token',
  headerToken: 'header_token',
} as const

export const USER_SYNC_QUERY_MODE = {
  listAndSearch: 'list_and_search',
  exactLookup: 'exact_lookup',
} as const

export const PRE_PROVISION_MODE = {
  create: 'create',
  bindExisting: 'bind_existing',
  updateGrants: 'update_grants',
} as const

export const CHANNEL_HEALTH_STATUS = {
  healthy: 'healthy',
  failed: 'failed',
  unknown: 'unknown',
} as const

export const USER_STATUS = {
  disabled: 0,
  enabled: 1,
} as const

export const HEALTH_POLL_INITIAL_MS = 1000
export const HEALTH_POLL_MAX_MS = 8000
export const DEFAULT_LIST_PAGE_SIZE = 12
export const MANUAL_BIND_PAGE_SIZE = 10
export const MAX_ICON_BYTES = 2 * 1024 * 1024
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024
export const ERROR_PREVIEW_LIMIT = 3
export const UNBIND_PREVIEW_LIMIT = 5
