import type { ObjectPresentation } from '@jetlinks-web-core/types/object-presentation'

/** Account labels belong to identity management; directory consumers do not infer user fields. */
export default {
  organization: {
    typeId: 'org',
    fields: [],
    directorySubtitle: () => undefined
  },
  user: {
    typeId: 'user',
    fields: [],
    directorySubtitle: (object) =>
      typeof object.username === 'string' && object.username.trim() ? object.username : undefined
  }
} satisfies Record<string, ObjectPresentation>
