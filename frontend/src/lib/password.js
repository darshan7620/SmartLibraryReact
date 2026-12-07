/**
 * PBKDF2-SHA-256 password hashing via Web Crypto.
 *
 * The plan requires a unique salt per user, no plaintext storage, and a stored
 * iteration count so the cost can be raised later. This module is a pure
 * primitive: it contains no login, session, or role logic. Phase 3 uses it only
 * to hash the demo seed credentials; Phase 4's auth service will call the same
 * functions.
 */

export const PBKDF2_ALGORITHM = 'PBKDF2'
export const PBKDF2_HASH = 'SHA-256'
export const DEFAULT_PBKDF2_ITERATIONS = 600000
export const SALT_BYTES = 16
export const KEY_BYTES = 32

function getCrypto() {
  const cryptoObject = globalThis.crypto
  if (!cryptoObject || !cryptoObject.subtle || typeof cryptoObject.getRandomValues !== 'function') {
    throw new Error('Web Crypto is not available in this environment')
  }
  return cryptoObject
}

function toBase64(bytes) {
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

function fromBase64(value) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

async function derive(password, salt, iterations) {
  const cryptoObject = getCrypto()
  const keyMaterial = await cryptoObject.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: PBKDF2_ALGORITHM },
    false,
    ['deriveBits'],
  )
  const bits = await cryptoObject.subtle.deriveBits(
    {
      name: PBKDF2_ALGORITHM,
      salt,
      iterations,
      hash: PBKDF2_HASH,
    },
    keyMaterial,
    KEY_BYTES * 8,
  )
  return new Uint8Array(bits)
}

/** Compare two byte arrays without early exit, to avoid timing leaks. */
export function constantTimeEqual(left, right) {
  if (!left || !right || left.length !== right.length) {
    return false
  }
  let difference = 0
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index]
  }
  return difference === 0
}

/**
 * Hash a password and return the three fields stored on a user record.
 * A fresh 16-byte salt is generated on every call.
 */
export async function hashPassword(password, { iterations = DEFAULT_PBKDF2_ITERATIONS } = {}) {
  if (typeof password !== 'string' || password.length === 0) {
    throw new TypeError('password must be a non-empty string')
  }
  if (!Number.isInteger(iterations) || iterations <= 0) {
    throw new TypeError('iterations must be a positive integer')
  }
  const cryptoObject = getCrypto()
  const salt = cryptoObject.getRandomValues(new Uint8Array(SALT_BYTES))
  const derived = await derive(password, salt, iterations)
  return {
    passwordHash: toBase64(derived),
    passwordSalt: toBase64(salt),
    passwordIterations: iterations,
  }
}

/** Verify a candidate password against a stored user record. */
export async function verifyPassword(password, user) {
  if (typeof password !== 'string' || !user) {
    return false
  }
  const { passwordHash, passwordSalt, passwordIterations } = user
  if (
    typeof passwordHash !== 'string' ||
    typeof passwordSalt !== 'string' ||
    !Number.isInteger(passwordIterations) ||
    passwordIterations <= 0
  ) {
    return false
  }
  try {
    const expected = fromBase64(passwordHash)
    const salt = fromBase64(passwordSalt)
    const actual = await derive(password, salt, passwordIterations)
    return constantTimeEqual(expected, actual)
  } catch {
    return false
  }
}
