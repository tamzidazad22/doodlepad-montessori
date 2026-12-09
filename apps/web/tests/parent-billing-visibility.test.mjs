import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'

const webDir = path.resolve(fileURLToPath(import.meta.url), '../..')
const parentView = loadTypescript(path.join(webDir, 'src/lib/parent-view.ts'))
const parentPortalServer = loadTypescript(path.join(webDir, 'src/lib/parent-portal-server.ts'))
const badgesServer = loadTypescript(path.join(webDir, 'src/lib/badges-server.ts'))

test('attentionItems suppresses invoice items when invoices list is empty (billing disabled)', () => {
  const dummyInvoices = [
    {
      id: 'inv-1',
      title: 'Tuition November 2026',
      amount: 1000,
      currency: 'USD',
      due_date: '2026-11-30',
      status: 'sent',
    },
  ]

  // Billing enabled: invoices are shown
  const showBillingTrue = true
  const itemsWithBilling = parentView.attentionItems({
    unansweredForms: 0,
    invoices: showBillingTrue ? dummyInvoices : [],
    today: '2026-12-01',
  })
  assert.equal(itemsWithBilling.length, 1)
  assert.equal(itemsWithBilling[0].key, 'invoice-inv-1')
  assert.match(itemsWithBilling[0].text, /Tuition November 2026/)

  // Billing disabled: invoices are passed as empty array, no items returned
  const showBillingFalse = false
  const itemsWithoutBilling = parentView.attentionItems({
    unansweredForms: 0,
    invoices: showBillingFalse ? dummyInvoices : [],
    today: '2026-12-01',
  })
  assert.deepEqual(itemsWithoutBilling, [])

  // Even with unanswered forms, no invoice items are returned when billing is disabled
  const itemsWithFormsOnly = parentView.attentionItems({
    unansweredForms: 2,
    invoices: showBillingFalse ? dummyInvoices : [],
    today: '2026-12-01',
  })
  assert.equal(itemsWithFormsOnly.length, 1)
  assert.equal(itemsWithFormsOnly[0].key, 'forms')
})

test('ParentHome.tsx guards loadInvoices and attentionItems with showBilling check', () => {
  const content = readFileSync(
    path.join(webDir, 'src/app/(dashboard)/parents/ParentHome.tsx'),
    'utf8',
  )

  // 1. Checks showBilling calculation
  assert.match(
    content,
    /const showBilling =\s*base\.moduleVisibility\.billing !== false &&\s*base\.moduleVisibility\['billing\.tuition_invoicing'\] !== false/,
    'ParentHome must compute showBilling verifying both billing and billing.tuition_invoicing',
  )

  // 2. Checks conditional loadInvoices in Promise.all
  assert.match(
    content,
    /showBilling \|\| base\.awaiting\.length > 0 \? loadInvoices\(base\) : Promise\.resolve\(\[\]\)/,
    'ParentHome must only load invoices if showBilling is true or awaiting admission fee > 0',
  )

  // 3. Checks attentionItems invocation
  assert.match(
    content,
    /attentionItems\(\{\s*unansweredForms,\s*invoices: showBilling \? invoices : \[\],\s*today: dayString\(now\)\s*\}\)/,
    'ParentHome must pass invoices: showBilling ? invoices : [] to attentionItems',
  )
})

test('loadInvoices returns [] immediately without querying database when billing is disabled and awaiting is empty', async () => {
  let queried = false
  const throwingAdmin = {
    from() {
      queried = true
      throw new Error('Database queried when billing is disabled!')
    },
  }

  // Case 1: billing is false
  const baseBillingFalse = {
    user: { email: 'parent@example.com' },
    moduleVisibility: { billing: false, 'billing.tuition_invoicing': true },
    awaiting: [],
    admin: throwingAdmin,
  }
  const result1 = await parentPortalServer.loadInvoices(baseBillingFalse)
  assert.deepEqual(result1, [])
  assert.equal(queried, false)

  // Case 2: billing.tuition_invoicing is false
  const baseTuitionFalse = {
    user: { email: 'parent@example.com' },
    moduleVisibility: { billing: true, 'billing.tuition_invoicing': false },
    awaiting: [],
    admin: throwingAdmin,
  }
  const result2 = await parentPortalServer.loadInvoices(baseTuitionFalse)
  assert.deepEqual(result2, [])
  assert.equal(queried, false)
})

test('loadInvoices queries database when billing is disabled but family has awaiting admission fee', async () => {
  let queried = false
  const mockAdmin = {
    from(table) {
      if (table === 'invoices') {
        queried = true
        return {
          select() { return this },
          ilike() { return this },
          neq() { return this },
          order() { return this },
          limit() {
            return Promise.resolve({
              data: [
                {
                  id: 'inv-adm-1',
                  title: 'Admission Fee',
                  amount: 150,
                  currency: 'USD',
                  status: 'sent',
                  due_date: '2026-12-15',
                },
              ],
            })
          },
        }
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  }

  const baseWithAwaiting = {
    user: { email: 'parent@example.com' },
    moduleVisibility: { billing: false, 'billing.tuition_invoicing': false },
    awaiting: [{ id: 'child-1' }],
    admin: mockAdmin,
  }
  const result = await parentPortalServer.loadInvoices(baseWithAwaiting)
  assert.equal(queried, true)
  assert.equal(result.length, 1)
  assert.equal(result[0].id, 'inv-adm-1')
})

test('loadInvoices queries database when billing is enabled', async () => {
  let queried = false
  const mockAdmin = {
    from(table) {
      if (table === 'invoices') {
        queried = true
        return {
          select() { return this },
          ilike() { return this },
          neq() { return this },
          order() { return this },
          limit() {
            return Promise.resolve({
              data: [
                {
                  id: 'inv-tuition',
                  title: 'November Tuition',
                  amount: 1000,
                  currency: 'USD',
                  status: 'sent',
                  due_date: '2026-11-30',
                },
              ],
            })
          },
        }
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  }

  const baseBillingEnabled = {
    user: { email: 'parent@example.com' },
    moduleVisibility: { billing: true, 'billing.tuition_invoicing': true },
    awaiting: [],
    admin: mockAdmin,
  }
  const result = await parentPortalServer.loadInvoices(baseBillingEnabled)
  assert.equal(queried, true)
  assert.equal(result.length, 1)
  assert.equal(result[0].id, 'inv-tuition')
})

test('parentBadges does not query invoices and sets billing: 0 when school billing is disabled', async () => {
  let invoicesQueried = false
  const createMockAdmin = (schoolModuleVisibility) => ({
    from(table) {
      if (table === 'invoices') {
        invoicesQueried = true
        return {
          select() { return this },
          ilike() { return this },
          eq() { return this },
          gt() { return Promise.resolve({ count: 7, error: null }) },
        }
      }
      if (table === 'families') {
        const obj = {
          select() { return obj },
          eq() { return obj },
          in() { return Promise.resolve({ data: [{ id: 'fam-1', school_id: 'school-1' }] }) },
          then(resolve) { resolve({ data: [{ id: 'fam-1' }], error: null }) },
        }
        return obj
      }
      if (table === 'students') {
        return {
          select() { return this },
          in() { return this },
          eq() { return Promise.resolve({ data: [] }) },
        }
      }
      if (table === 'portal_seen') {
        return {
          select() { return this },
          eq() { return this },
          maybeSingle() { return Promise.resolve({ data: { seen_at: '2026-11-01T00:00:00Z' } }) },
        }
      }
      if (table === 'schools') {
        return {
          select() { return this },
          in() {
            return Promise.resolve({
              data: [{ id: 'school-1', module_visibility: schoolModuleVisibility }],
            })
          },
        }
      }
      if (table === 'school_classes') {
        return {
          select() { return this },
          overlaps() { return this },
          eq() { return Promise.resolve({ data: [] }) },
        }
      }
      if (table === 'announcements') {
        return {
          select() { return this },
          in() { return this },
          or() { return this },
          gt() { return this },
          limit() { return Promise.resolve({ data: [] }) },
        }
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  })

  const user = {
    id: 'user-1',
    email: 'parent@example.com',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
  }

  // 1. billing: false -> billing: 0, no invoices query
  invoicesQueried = false
  const badges1 = await badgesServer.loadBadges(
    createMockAdmin({ billing: false, 'billing.tuition_invoicing': true }),
    user,
    'parent',
  )
  assert.equal(badges1.billing, 0)
  assert.equal(invoicesQueried, false)

  // 2. billing.tuition_invoicing: false -> billing: 0, no invoices query
  invoicesQueried = false
  const badges2 = await badgesServer.loadBadges(
    createMockAdmin({ billing: true, 'billing.tuition_invoicing': false }),
    user,
    'parent',
  )
  assert.equal(badges2.billing, 0)
  assert.equal(invoicesQueried, false)

  // 3. billing: true -> invoices queried, returns count
  invoicesQueried = false
  const badges3 = await badgesServer.loadBadges(
    createMockAdmin({ billing: true, 'billing.tuition_invoicing': true }),
    user,
    'parent',
  )
  assert.equal(badges3.billing, 7)
  assert.equal(invoicesQueried, true)
})
