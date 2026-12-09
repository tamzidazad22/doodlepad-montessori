import test from 'node:test'
import assert from 'node:assert/strict'
import { loadTypescript } from './helpers/load-typescript.mjs'

const lib = loadTypescript(new URL('../src/lib/roles-users.ts', import.meta.url).pathname, {})

test('consolidateSchoolUsers includes primary owner and co-operators in order', () => {
  const users = lib.consolidateSchoolUsers({
    operator: { id: 'owner-1', email: 'owner@school.org', name: 'Primary Owner' },
    operators: [
      // Primary owner row in school_operators should be skipped by id
      { id: 'owner-1', email: 'owner@school.org', name: 'Primary Owner', role: 'operator', status: 'active', user_id: 'owner-1' },
      // Primary owner row in school_operators with different id but same user_id should be skipped
      { id: 'op-membership-owner', email: 'owner@school.org', name: 'Primary Owner', role: 'operator', status: 'active', user_id: 'owner-1' },
      // Active co-operator with account
      { id: 'co-op-1', email: 'coop1@school.org', name: 'Co-Operator One', role: 'operator', status: 'active', user_id: 'user-co-1' },
      // Invited co-operator without account yet
      { id: 'co-op-2', email: 'coop2@school.org', name: 'Co-Operator Two', role: 'operator', status: 'invited', user_id: null },
      // Inactive co-operator
      { id: 'co-op-3', email: 'coop3@school.org', name: 'Co-Operator Three', role: 'operator', status: 'inactive', user_id: 'user-co-3' },
      // Co-operator without name (falls back to email)
      { id: 'co-op-4', email: 'noname@school.org', name: null, role: 'operator', status: 'invited', user_id: null },
    ],
    staff: [
      { id: 's1', name: 'Teacher Guide', email: 'guide@school.org', role: 'teacher_guide', status: 'active', user_id: 'u-guide' },
    ],
    invitations: [
      // Invitation for co-operator already listed in operators should NOT be duplicated
      { id: 'inv-coop2', email: 'coop2@school.org', role: 'operator', token: 'tok-op', accepted_at: null, revoked_at: null },
      // Standalone operator invitation (e.g. pending invitation without membership row)
      { id: 'inv-coop-standalone', email: 'newleader@school.org', role: 'operator', token: 'tok-new', accepted_at: null, revoked_at: null },
    ],
  })

  // Primary owner
  const owner = users.find((u) => u.id === 'owner-1')
  assert.ok(owner, 'Primary owner should be present')
  assert.equal(owner.kind, 'operator')
  assert.equal(owner.roleKey, 'operator')
  assert.equal(owner.subMeta, 'School owner')
  assert.equal(owner.status, 'active')
  assert.equal(owner.displayName, 'Primary Owner')
  assert.equal(owner.email, 'owner@school.org')

  // Co-operators
  const coop1 = users.find((u) => u.id === 'co-op-1')
  assert.ok(coop1, 'Active co-operator should be present')
  assert.equal(coop1.kind, 'operator')
  assert.equal(coop1.roleKey, 'operator')
  assert.equal(coop1.subMeta, 'School operator')
  assert.equal(coop1.status, 'active')
  assert.equal(coop1.userId, 'user-co-1')

  const coop2 = users.find((u) => u.id === 'co-op-2')
  assert.ok(coop2, 'Invited co-operator should be present')
  assert.equal(coop2.kind, 'operator')
  assert.equal(coop2.roleKey, 'operator')
  assert.equal(coop2.subMeta, 'School operator')
  assert.equal(coop2.status, 'invited')
  assert.equal(coop2.userId, null)

  const coop3 = users.find((u) => u.id === 'co-op-3')
  assert.ok(coop3, 'Inactive co-operator should be present')
  assert.equal(coop3.status, 'inactive')
  assert.equal(coop3.subMeta, 'School operator')

  const coop4 = users.find((u) => u.id === 'co-op-4')
  assert.ok(coop4, 'No-name co-operator should fall back to email')
  assert.equal(coop4.displayName, 'noname@school.org')

  // Duplicate email invitation is dropped; standalone invitation remains
  const invitations = users.filter((u) => u.kind === 'invitation')
  assert.equal(invitations.length, 1)
  assert.equal(invitations[0].email, 'newleader@school.org')
  assert.equal(invitations[0].roleKey, 'operator')

  // Total operators count
  const counts = lib.roleCounts(users)
  // 1 owner + 4 co-operators + 1 standalone operator invitation = 6 operators
  assert.equal(counts.operator, 6)
  assert.equal(counts.staff, 1)
  assert.equal(counts.all, 7)
})

test('filterRoleUsers filters operators by search, role and status', () => {
  const users = lib.consolidateSchoolUsers({
    operator: { id: 'owner-1', email: 'boss@school.org', name: 'Alice Owner' },
    operators: [
      { id: 'co-1', email: 'bob@school.org', name: 'Bob Leader', role: 'operator', status: 'active', user_id: 'u-bob' },
      { id: 'co-2', email: 'charlie@school.org', name: 'Charlie Co-Op', role: 'operator', status: 'invited', user_id: null },
      { id: 'co-3', email: 'dana@school.org', name: 'Dana Past', role: 'operator', status: 'inactive', user_id: 'u-dana' },
    ],
  })

  // Role filter: only operators
  const operators = lib.filterRoleUsers(users, { role: 'operator' })
  assert.equal(operators.length, 4)

  // Status filters
  const activeOps = lib.filterRoleUsers(users, { role: 'operator', status: 'active' })
  assert.equal(activeOps.length, 2) // Alice Owner + Bob Leader

  const invitedOps = lib.filterRoleUsers(users, { role: 'operator', status: 'invited' })
  assert.equal(invitedOps.length, 1) // Charlie Co-Op
  assert.equal(invitedOps[0].displayName, 'Charlie Co-Op')

  const inactiveOps = lib.filterRoleUsers(users, { role: 'operator', status: 'inactive' })
  assert.equal(inactiveOps.length, 1) // Dana Past

  // Text search
  const searched = lib.filterRoleUsers(users, { search: 'bob' })
  assert.equal(searched.length, 1)
  assert.equal(searched[0].id, 'co-1')
})
