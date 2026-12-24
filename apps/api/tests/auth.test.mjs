import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { describe, test } from 'node:test'
import bcrypt from 'bcryptjs'
import { bcryptCost, checkPasswordChange, hashPassword, needsRehash, passwordMatches } from '../server/utils/password.ts'
import { hasAnyRole, refuseAccess, roleList, userPayload } from '../server/utils/authUser.ts'
import { mintLaravelToken } from '../server/utils/laravelToken.ts'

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

describe('password change rules', () => {
  const valid = { current_password: 'old-password', password: 'new-password', password_confirmation: 'new-password' }

  test('a valid change passes', () => {
    assert.deepEqual(checkPasswordChange(valid), { ok: true, current: 'old-password', next: 'new-password' })
  })

  test('each rule reports under its field', () => {
    assert.deepEqual(checkPasswordChange({}).errors, {
      current_password: ['請輸入目前密碼。'],
      password: ['請輸入新密碼。'],
    })
    assert.deepEqual(checkPasswordChange({ ...valid, password: 'short', password_confirmation: 'short' }).errors, {
      password: ['新密碼至少需要 8 碼。'],
    })
    assert.deepEqual(checkPasswordChange({ ...valid, password_confirmation: 'other-password' }).errors, {
      password: ['兩次輸入的新密碼不一致。'],
    })
    assert.deepEqual(checkPasswordChange({ ...valid, password: 'old-password', password_confirmation: 'old-password' }).errors, {
      password: ['新密碼不可與目前密碼相同。'],
    })
    const long = 'a'.repeat(129)
    assert.deepEqual(checkPasswordChange({ ...valid, password: long, password_confirmation: long }).errors, {
      password: ['新密碼不可超過 128 碼。'],
    })
  })

  test('length counts characters, not bytes', () => {
    const chinese = '密碼密碼密碼密碼' // 8 characters, 24 bytes
    assert.equal(checkPasswordChange({ ...valid, password: chinese, password_confirmation: chinese }).ok, true)
  })
})

describe('account rules', () => {
  const user = {
    id: 7, name: 'A', account: 'a', email: null, phone: null,
    role: 'venue_ops', roles: ['venue_ops'], isActive: true, mustChangePassword: false,
  }

  test('roleList puts the primary role first and drops repeats and blanks', () => {
    assert.deepEqual(roleList('venue_ops', ['security', 'venue_ops', '', null]), ['venue_ops', 'security'])
    assert.deepEqual(roleList('admin', null), ['admin'])
  })

  test('userPayload matches the Laravel response (id as a string)', () => {
    assert.deepEqual(userPayload(user), {
      id: '7', account: 'a', email: null, name: 'A', role: 'venue_ops',
      roles: ['venue_ops'], phone: null, mustChangePassword: false,
    })
  })

  test('a disabled account is refused everywhere', () => {
    assert.equal(refuseAccess('/api/auth/session', { ...user, isActive: false }, false)?.status, 403)
  })

  test('a closed activity locks the applicant out of everything but logout', () => {
    assert.deepEqual(refuseAccess('/api/applications', user, true), {
      status: 423, message: '此活動已結案，活動單位帳號目前無法使用。', code: 'ACTIVITY_CLOSED',
    })
    assert.equal(refuseAccess('/api/auth/logout', user, true), undefined)
  })

  test('a required password change allows only session, logout and change-password', () => {
    const pending = { ...user, mustChangePassword: true }
    assert.equal(refuseAccess('/api/applications', pending, false)?.code, 'PASSWORD_CHANGE_REQUIRED')
    for (const path of ['/api/auth/session', '/api/auth/logout', '/api/auth/change-password']) {
      assert.equal(refuseAccess(path, pending, false), undefined)
    }
  })

  test('roles: admin always passes, departments expand', () => {
    assert.equal(hasAnyRole({ roles: ['admin'] }, ['security']), true)
    assert.equal(hasAnyRole({ roles: ['operations_staff'] }, ['operations']), true)
    assert.equal(hasAnyRole({ roles: ['business_staff'] }, ['operations']), false)
  })
})

describe('Laravel token', () => {
  const secret = 's'.repeat(64)
  const now = Date.UTC(2026, 11, 24, 9, 0, 0)

  test('is an HS256 JWT signed with the backend secret', () => {
    const token = mintLaravelToken(42, secret, now)
    const [header, payload, signature] = token.split('.')
    assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url')), { typ: 'JWT', alg: 'HS256' })
    assert.equal(signature, createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url'))
  })

  test('carries every claim jwt-auth requires, valid now and for five minutes', () => {
    const payload = JSON.parse(Buffer.from(mintLaravelToken(42, secret, now).split('.')[1], 'base64url'))
    const seconds = now / 1000
    assert.equal(payload.sub, '42')
    // sha1('App\\Models\\User'): jwt-auth's lock_subject check
    assert.equal(payload.prv, '23bd5c8949f600adb39e701c400872db7a5976f7')
    assert.ok(payload.iat <= seconds && payload.nbf <= seconds)
    assert.equal(payload.exp, seconds + 300)
    assert.match(payload.jti, /^[0-9a-f]{32}$/)
    assert.ok(payload.iss)
  })

  test('every token is unique', () => {
    assert.notEqual(mintLaravelToken(1, secret, now), mintLaravelToken(1, secret, now))
  })

  test('refuses to sign without a secret', () => {
    assert.throws(() => mintLaravelToken(1, ''), /LARAVEL_JWT_SECRET/)
  })
})
