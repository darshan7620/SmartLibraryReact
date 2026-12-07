import { createRepository } from './base.js'
import {
  assertUniqueField,
  nowTimestamp,
  sameText,
  trimOrNull,
  trimRequired,
} from './helpers.js'
import { ResourceInUseError } from '../lib/errors.js'
import { Validator } from '../lib/validation.js'

function normalize(db, data) {
  return {
    id: data.id,
    version: data.version,
    name: trimRequired(data.name),
    description: trimOrNull(data.description),
    createdAt: trimOrNull(data.createdAt) ?? nowTimestamp(),
  }
}

function validate(db, category) {
  const validator = new Validator(category, 'category')
  validator
    .requiredString('name', { max: 100 })
    .optionalString('description', { max: 500 })
    .requiredDateTime('createdAt')
    .throwIfInvalid()

  assertUniqueField(
    db,
    'categories',
    'name',
    category.name,
    `Category with name '${category.name}' already exists`,
    { exceptId: category.id },
  )
}

function beforeRemove(db, category) {
  if (db.books.some((book) => book.categoryId === category.id)) {
    throw new ResourceInUseError(
      `Category ${category.id} cannot be deleted because books reference it`,
    )
  }
}

export const categoriesRepository = {
  ...createRepository({
    key: 'categories',
    counter: 'category',
    entity: 'Category',
    normalize,
    validate,
    beforeRemove,
  }),

  findByName(db, name) {
    const key = trimOrNull(name)
    if (key === null) {
      return null
    }
    return db.categories.find((category) => sameText(category.name, key)) ?? null
  },

  existsByName(db, name, { exceptId = null } = {}) {
    const found = this.findByName(db, name)
    return found !== null && found.id !== exceptId
  },
}
