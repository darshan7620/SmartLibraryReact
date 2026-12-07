/**
 * Spring-Data-compatible paging helpers.
 *
 * Pages call list endpoints with parameter combinations such as
 * `{ page: 0, size: 20, sort: 'title,asc' }` and expect the old `PageResponse`
 * shape. Sorting is stable and uses `id` as the final tie-break so rows cannot be
 * repeated or skipped between pages.
 */

export const DEFAULT_PAGE = 0
export const DEFAULT_SIZE = 20
export const DEFAULT_SORT = 'id,asc'

export function parseSort(sort = DEFAULT_SORT) {
  if (Array.isArray(sort)) {
    return sort.flatMap((entry) => parseSort(entry))
  }
  if (typeof sort !== 'string' || sort.trim() === '') {
    return parseSort(DEFAULT_SORT)
  }
  const parts = sort
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  const specs = []
  let index = 0
  while (index < parts.length) {
    const field = parts[index]
    let direction = 'asc'
    const next = parts[index + 1]?.toLowerCase()
    if (next === 'asc' || next === 'desc') {
      direction = next
      index += 2
    } else {
      index += 1
    }
    specs.push({ field, direction })
  }
  return specs
}

function compareValues(left, right) {
  const leftEmpty = left === null || left === undefined
  const rightEmpty = right === null || right === undefined
  if (leftEmpty && rightEmpty) return 0
  if (leftEmpty) return 1
  if (rightEmpty) return -1

  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }
  if (typeof left === 'boolean' && typeof right === 'boolean') {
    return left === right ? 0 : left ? 1 : -1
  }
  return String(left).localeCompare(String(right), undefined, { sensitivity: 'base' })
}

export function sortItems(items, sort = DEFAULT_SORT) {
  const specs = parseSort(sort)
  const includesId = specs.some((spec) => spec.field === 'id')
  const ordered = [...items]
  ordered.sort((left, right) => {
    for (const spec of specs) {
      const comparison = compareValues(left?.[spec.field], right?.[spec.field])
      if (comparison !== 0) {
        return spec.direction === 'desc' ? -comparison : comparison
      }
    }
    if (includesId) {
      return 0
    }
    return compareValues(left?.id, right?.id)
  })
  return ordered
}

export function pageResponse(content, page, size, totalElements) {
  const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size)
  return {
    content,
    page,
    size,
    totalElements,
    totalPages,
    first: page === 0,
    last: totalPages === 0 || page >= totalPages - 1,
  }
}

export function paginate(items, options = {}) {
  const page = normalizePage(options.page)
  const size = normalizeSize(options.size)
  const sorted = sortItems(items, options.sort ?? DEFAULT_SORT)
  const totalElements = sorted.length
  const start = page * size
  const content = start >= totalElements ? [] : sorted.slice(start, start + size)
  return pageResponse(content, page, size, totalElements)
}

export function searchAndPaginate(items, predicate, options = {}) {
  const filtered = typeof predicate === 'function' ? items.filter(predicate) : items
  return paginate(filtered, options)
}

function normalizePage(value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0) {
    return DEFAULT_PAGE
  }
  return number
}

function normalizeSize(value) {
  const number = Number(value)
  if (!Number.isInteger(number) || number <= 0) {
    return DEFAULT_SIZE
  }
  return number
}
