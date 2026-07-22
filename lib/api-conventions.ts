/**
 * Site-wide API conventions (pairs with lib/http.ts `{ success, data?, error? }`).
 * List endpoints should use okPaged or include page/pageSize/total in data.
 */

/** Optional business error codes on error.code for client-side handling. */
export const ApiErrorCode = {
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION",
  CONFLICT: "CONFLICT",
  PAYLOAD_TOO_LARGE: "PAYLOAD_TOO_LARGE",
} as const

export type ApiErrorCodeType = (typeof ApiErrorCode)[keyof typeof ApiErrorCode]

export type PagedMeta = {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export function emptyPaged<T>(page: number, pageSize: number): { items: T[]; meta: PagedMeta } {
  return {
    items: [],
    meta: {
      page,
      pageSize,
      total: 0,
      totalPages: 0,
    },
  }
}

export function buildPagedMeta(total: number, page: number, pageSize: number): PagedMeta {
  const totalPages = pageSize > 0 ? Math.ceil(total / pageSize) : 0
  return { page, pageSize, total, totalPages }
}
