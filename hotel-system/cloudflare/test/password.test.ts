import { describe, expect, it } from 'vitest'
import { hashPassword, sha256Hex, verifyPassword } from '../src/lib/password'

describe('password hashing', () => {
  it('verifies the original password against its hash', async () => {
    const stored = await hashPassword('correct horse battery')
    expect(await verifyPassword('correct horse battery', stored)).toBe(true)
  })

  it('rejects a wrong password', async () => {
    const stored = await hashPassword('correct horse battery')
    expect(await verifyPassword('wrong password', stored)).toBe(false)
  })

  it('produces a different hash each time because the salt is random', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'))
  })

  it('rejects stored values that are not in the pbkdf2 format', async () => {
    expect(await verifyPassword('x', '$2b$10$legacybcrypthashvalue')).toBe(false)
    expect(await verifyPassword('x', '')).toBe(false)
  })
})

describe('sha256Hex', () => {
  it('returns the known digest for "abc"', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})
