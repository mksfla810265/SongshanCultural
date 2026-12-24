import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import bcrypt from 'bcryptjs'
import { bcryptCost, hashPassword, needsRehash, passwordMatches } from '../src/password.ts'

// Made by PHP 8.6: password_hash('correct horse 密碼', PASSWORD_BCRYPT, ['cost' => 4])
const PHP_HASH = '$2y$04$k8ZwuADtHneZJgRwdsCATeUtc8Z2WUGQQ8cpau/GrjlhN8R8eu0tO'

describe('password hashes', () => {
  test('a hash written by Laravel (PHP $2y$) verifies', async () => {
    assert.equal(await passwordMatches('correct horse 密碼', PHP_HASH), true)
    assert.equal(await passwordMatches('correct horse', PHP_HASH), false)
  })

  test('anything that is not a bcrypt hash never matches', async () => {
    assert.equal(await passwordMatches('x', ''), false)
    assert.equal(await passwordMatches('x', null), false)
    assert.equal(await passwordMatches('plaintext', 'plaintext'), false)
  })

  test('new hashes use the $2y$ prefix PHP recognises, and verify', async () => {
    const hash = await hashPassword('新密碼 12345', 4)
    assert.match(hash, /^\$2y\$04\$/)
    assert.equal(await passwordMatches('新密碼 12345', hash), true)
    assert.equal(await bcrypt.compare('新密碼 12345', hash), true)
  })

  test('needsRehash follows the configured cost', () => {
    assert.equal(bcryptCost(PHP_HASH), 4)
    assert.equal(needsRehash(PHP_HASH, 4), false)
    assert.equal(needsRehash(PHP_HASH, 12), true)
  })
})
