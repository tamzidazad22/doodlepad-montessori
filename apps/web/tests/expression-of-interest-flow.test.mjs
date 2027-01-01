import assert from 'node:assert/strict'
import * as crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { NextRequest, NextResponse } from 'next/server.js'
import ts from 'typescript'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url))
const load = (file, dependencies) => loadTypescript(path(file), dependencies)
const families = load('src/lib/families.ts')
const enrolment = load('src/lib/enrolment.ts', { '@/lib/families': families })
const formBuilder = load('src/lib/enrolment-form-builder.ts', { '@/lib/enrolment': enrolment })
const enrolmentServer = load('src/lib/enrolment-server.ts', {
  'server-only': {}, 'node:crypto': crypto,
})
const origin = 'https://school.example.test'
const token = 'school-token-20261130'
const packet = {
  id: 'packet-one',
  school_id: 'school-one',
  token,
  is_open: true,
  intro: 'Welcome to the full packet',
  waiver_text: 'Full packet waiver',
  terms_text: 'Full packet terms',
  activities: ['Photo consent'],
}
const school = { name: 'Maple Microschool', logoUrl: null, contactEmail: 'office@example.test' }
const inquiry = {
  guardian_name: ' Amira Lee ',
  email: ' AMIRA@example.test ',
  phone: ' 416 555 0107 ',
  child_first_name: ' Riley ',
  child_last_name: ' Lee ',
  child_date_of_birth: '2020-05-15',
  target_start_date: '2027-09-07',
  notes: ' Is there a spring open house? ',
}

function jsxModule(file, dependencies = {}, globals = {}) {
  const filename = path(file)
  const localRequire = createRequire(filename)
  const module = { exports: {} }
  const jsx = (type, props) => ({ type, props })
  const require = (name) => {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' }
    if (Object.hasOwn(dependencies, name)) return dependencies[name]
    if (name.startsWith('@/components/')) {
      return new Proxy({}, { get: (_, component) => component })
    }
    // Anything the test did not fake is a real library module; load it the way the shared loader does.
    if (name.startsWith('@/lib/') && !name.startsWith('@/lib/supabase/')) return loadTypescript(path(`src/lib/${name.slice(6)}.ts`))
    return localRequire(name)
  }
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  })
  new Function('require', 'module', 'exports', ...Object.keys(globals), outputText)(
    require, module, module.exports, ...Object.values(globals),
  )
  return module.exports
}

function renderWithState(file, name, dependencies, globals) {
  const state = []
  let cursor = 0
  const effects = []
  const component = jsxModule(file, {
    ...dependencies,
    react: {
      useState(initial) {
        const index = cursor++
        if (!(index in state)) state[index] = initial
        return [state[index], (value) => {
          state[index] = typeof value === 'function' ? value(state[index]) : value
        }]
      },
      useMemo: (calc) => calc(),
      useEffect: (effect) => effects.push(effect),
    },
  }, globals)[name]
  return (props) => {
    cursor = 0
    const tree = component(props)
    for (const effect of effects.splice(0)) effect()
    return tree
  }
}

function elements(tree) {
  if (Array.isArray(tree)) return tree.flatMap(elements)
  if (!tree || typeof tree !== 'object') return []
  return [tree, ...elements(tree.props.children)]
}

function textContent(tree) {
  if (Array.isArray(tree)) return tree.map(textContent).join('')
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree)
  return tree ? textContent(tree.props?.children) : ''
}

function inMemoryDatabase() {
  const tables = {
    enrolment_forms: [{ ...packet }],
    enrolment_applications: [],
    families: [],
    invitations: [],
    students: [],
  }
  const admin = {
    from(table) {
      assert.ok(Object.hasOwn(tables, table), `Unexpected table: ${table}`)
      const filters = []
      let head = false
      let single = false
      let patch
      let inserted
      let limit = Infinity
      const query = {
        select(_columns, options) { head = options?.head ?? false; return query },
        eq(key, value) { filters.push((row) => row[key] === value); return query },
        is(key, value) { filters.push((row) => (row[key] ?? null) === value); return query },
        in(key, values) { filters.push((row) => values.includes(row[key])); return query },
        ilike(key, value) {
          const literal = value.replace(/\\([\\%_])/g, '$1').toLowerCase()
          filters.push((row) => row[key]?.toLowerCase() === literal)
          return query
        },
        gte(key, value) { filters.push((row) => row[key] >= value); return query },
        gt(key, value) { filters.push((row) => row[key] > value); return query },
        order() { return query },
        limit(value) { limit = value; return query },
        maybeSingle() { single = true; return query },
        single() { single = true; return query },
        insert(values) { inserted = values; return query },
        update(values) { patch = values; return query },
        then(resolve) {
          if (inserted) {
            const record = {
              id: crypto.randomUUID(), created_at: new Date().toISOString(), status: 'active', ...inserted,
            }
            tables[table].push(record)
            resolve({ data: single ? { ...record } : null, error: null })
            return
          }
          const rows = tables[table].filter((row) => filters.every((filter) => filter(row))).slice(0, limit)
          if (patch) rows.forEach((row) => Object.assign(row, patch))
          const copies = rows.map((row) => ({ ...row }))
          resolve({ data: head ? null : single ? copies[0] ?? null : copies, error: null, count: rows.length })
        },
      }
      return query
    },
  }
  return { admin, tables }
}

function setup({ sendEmail = async () => ({ sent: true }) } = {}) {
  const { admin, tables } = inMemoryDatabase()
  const adminModule = { createAdminClient: () => admin }
  const schoolModule = { getSchoolProfile: async () => school }
  const settingsModule = { getSchoolEnrolmentSettings: async () => ({ custom_questions: ['Full packet custom question'] }) }
  const emailed = []
  const eoiRoute = load('src/app/api/enrol/[token]/eoi/route.ts', {
    'node:crypto': crypto,
    'next/server': { NextResponse },
    '@/lib/supabase/admin': adminModule,
    '@/lib/enrolment': enrolment,
    '@/lib/enrolment-server': enrolmentServer,
  })
  const review = load('src/lib/enrolment-review-server.ts', {
    'server-only': {},
    '@/lib/enrolment': enrolment,
    '@/lib/enrolment-server': enrolmentServer,
    '@/lib/email': { sendEmail: async (message) => { emailed.push(message); return sendEmail(message) } },
    '@/lib/email-templates': load('src/lib/email-templates.ts'),
    '@/lib/invitations': load('src/lib/invitations.ts', { 'server-only': {}, 'node:crypto': crypto }),
    '@/lib/school-profile': schoolModule,
    '@/lib/enrolment-settings-server': settingsModule,
    '@/lib/enrolment-custom-questions': { getInMemoryCustomAnswers: () => null },
    '@/lib/admission': {},
    '@/lib/grades-server': {},
    '@/lib/invoice-mail-server': {},
    '@/lib/recurring-billing': {},
    '@/lib/school-settings': {},
    '@/lib/recurring-billing-server': {},
    '@/lib/post-admission': {},
  })
  const submit = (body = inquiry, selectedToken = token) => eoiRoute.POST(
    new NextRequest(`${origin}/api/enrol/${selectedToken}/eoi`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ token: selectedToken }) },
  )
  const offer = (id, schoolId) => {
    const route = load('src/app/api/enrolment/applications/[id]/route.ts', {
      'next/server': { NextResponse },
      '@/lib/supabase/admin': adminModule,
      '@/lib/auth/operator': {
        requireOperatorSchool: async () => schoolId
          ? { schoolId, user: { id: 'operator-one' } }
          : { error: 'Sign in required.', status: 401 },
      },
      '@/lib/enrolment-review-server': review,
      '@/lib/site-origin': { siteOrigin: (requestOrigin) => requestOrigin },
    })
    return route.POST(new NextRequest(`${origin}/api/enrolment/applications/${id}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'invite' }),
    }), { params: Promise.resolve({ id }) })
  }
  return { admin, adminModule, schoolModule, settingsModule, tables, review, emailed, submit, offer }
}

test('one-click clone shares a stripped-down public template and leaves the full packet intact', async () => {
  const { adminModule, schoolModule, settingsModule } = setup()
  const links = []
  const forms = renderWithState('src/app/(dashboard)/forms/FormsClient.tsx', 'default', {
    '@/lib/forms': load('src/lib/forms.ts'),
    '@/lib/form-templates': load('src/lib/form-templates.ts'),
    '@/lib/missing-information': load('src/lib/missing-information.ts'),
    '@/lib/enrolment': enrolment,
    './SendFormDialog': { SendFormDialog: () => null },
  }, {
    window: { location: { origin } },
    navigator: { clipboard: { writeText: async (link) => links.push(link) } },
    setTimeout: () => {},
  })
  const props = { viewerRole: 'operator', initialForms: [], eoiToken: token }
  const findLabel = (tree, label) => elements(tree).find(
    (element) => element.type === 'Button' && textContent(element) === label,
  )
  const cloneLabel = ' Clone as Expression of Interest'
  assert.equal(findLabel(forms({ ...props, viewerRole: 'parent' }), cloneLabel), undefined)
  findLabel(forms(props), cloneLabel).props.onClick()
  const dialog = elements(forms(props)).find((element) => element.type === 'Dialog' && element.props.open)
  assert.ok(dialog)
  const fields = elements(dialog).filter((element) => element.type === 'Badge').map(textContent)
  assert.deepEqual(fields, [...enrolment.EOI_CORE_FIELDS])
  await findLabel(dialog, 'Copy link').props.onClick()
  assert.deepEqual(links, [`${origin}/enrol/${token}?mode=eoi`])

  const renderEoi = renderWithState('src/app/enrol/[token]/EoiForm.tsx', 'EoiForm')
  const page = jsxModule('src/app/enrol/[token]/page.tsx', {
    'next/navigation': { notFound: () => assert.fail('The cloned link should resolve') },
    '@/lib/supabase/admin': adminModule,
    '@/lib/enrolment': enrolment,
    '@/lib/enrolment-server': enrolmentServer,
    '@/lib/school-profile': schoolModule,
    '@/lib/enrolment-settings-server': settingsModule,
    './EnrolmentForm': { EnrolmentForm: 'EnrolmentForm' },
    './EoiForm': { EoiForm: 'EoiForm' },
  }).default
  const shared = new URL(links[0])
  const renderPage = (searchParams) => page({
    params: Promise.resolve({ token: shared.pathname.split('/').at(-1) }),
    searchParams: Promise.resolve(searchParams),
  })
  const publicPage = elements(await renderPage(Object.fromEntries(shared.searchParams)))
  const template = publicPage.find((element) => element.type === 'EoiForm')
  assert.ok(template)
  assert.equal(publicPage.some((element) => element.type === 'EnrolmentForm'), false)
  const intake = elements(renderEoi(template.props))
  const fieldIds = intake.filter((element) => ['Input', 'Textarea'].includes(element.type)).map((element) => element.props.id)
  assert.deepEqual(fieldIds, [
    'guardian_name', 'email', 'phone', 'child_first_name', 'child_last_name',
    'child_date_of_birth', 'target_start_date', 'notes',
  ])
  const fullForm = elements(await renderPage({})).find((element) => element.type === 'EnrolmentForm')
  assert.equal(fullForm.props.content.waiver, packet.waiver_text)
  assert.deepEqual(fullForm.props.customQuestions, ['Full packet custom question'])
})

test('the public endpoint saves an unsigned inquiry and rejects bad or abusive submissions', async () => {
  const { tables, submit } = setup()
  assert.equal((await submit(inquiry, 'unknown-school-token')).status, 404)
  assert.equal((await submit({ ...inquiry, email: 'invalid' })).status, 400)
  assert.equal((await submit({ ...inquiry, child_date_of_birth: '2020-02-30' })).status, 400)
  assert.equal((await submit({ ...inquiry, target_start_date: '2027-02-30' })).status, 400)
  assert.equal((await submit({ ...inquiry, website: 'bot.example.test' })).status, 200)
  assert.equal(tables.enrolment_applications.length, 0)

  const response = await submit()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  const [row] = tables.enrolment_applications
  assert.deepEqual(
    [row.school_id, row.form_id, row.status, row.parent_name, row.parent_email, row.parent_phone],
    [packet.school_id, packet.id, 'inquiry', 'Amira Lee', 'amira@example.test', '416 555 0107'],
  )
  assert.equal(row.children.length, 1)
  assert.deepEqual(
    [row.children[0].first_name, row.children[0].last_name, row.children[0].date_of_birth, row.children[0].start_date],
    ['Riley', 'Lee', '2020-05-15', '2027-09-07'],
  )
  assert.deepEqual(row.acknowledgements, { signed_name: '' })
  assert.equal(row.custom_answers.notes, 'Is there a spring open house?')
  assert.equal(tables.families.length, 0)
  assert.equal(tables.invitations.length, 0)

  assert.equal((await submit()).status, 200)
  assert.equal((await submit()).status, 200)
  assert.equal((await submit()).status, 429)
  assert.equal(tables.enrolment_applications.length, 3)
})

function useTestInviteSecret(t) {
  const previousSecret = process.env.INVITE_TOKEN_SECRET
  process.env.INVITE_TOKEN_SECRET = 'local-fixture-only'
  t.after(() => {
    if (previousSecret === undefined) delete process.env.INVITE_TOKEN_SECRET
    else process.env.INVITE_TOKEN_SECRET = previousSecret
  })
}

test('the admissions pipeline loads only its school leads and records the operator invitation', async (t) => {
  useTestInviteSecret(t)
  const { admin, tables, submit, review, offer, emailed } = setup()
  assert.equal((await submit()).status, 200)
  assert.deepEqual(await review.listApplications(admin, 'school-two'), [])
  const [lead] = await review.listApplications(admin, packet.school_id)
  assert.equal(lead.status, 'inquiry')
  assert.equal(lead.children[0].first_name, 'Riley')
  assert.equal(lead.parent_email, 'amira@example.test')
  assert.ok(lead.created_at)

  assert.equal((await offer(lead.id, null)).status, 401)
  assert.equal((await offer(lead.id, 'school-two')).status, 404)
  assert.equal(emailed.length, 0)

  const admissions = renderWithState('src/app/(dashboard)/enrolment/EnrolmentClient.tsx', 'default', {
    '@/lib/enrolment': enrolment,
    '@/lib/form-templates': load('src/lib/form-templates.ts'),
    '@/lib/enrolment-custom-questions': load('src/lib/enrolment-custom-questions.ts'),
    '@/lib/enrolment-form-builder': formBuilder,
    './FormQuestions': {
      CoreQuestions: () => null,
      CustomQuestions: () => null,
    },
  }, {
    fetch: (url, options) => {
      assert.equal(url, `/api/enrolment/applications/${lead.id}`)
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(options.body), { action: 'invite' })
      return offer(lead.id, packet.school_id)
    },
  })
  const props = { initialForm: packet, initialApplications: [lead], grades: [], currency: 'CAD' }
  const tab = elements(admissions(props)).find((element) => element.type === 'select' && element.props.value === 'pending')
  tab.props.onChange({ target: { value: 'inquiries' } })
  const renderCard = () => {
    const node = elements(admissions(props)).find((element) => element.props.app?.id === lead.id)
    assert.ok(node)
    return node.type(node.props)
  }
  const card = renderCard()
  for (const detail of ['Riley Lee', 'Amira Lee', 'amira@example.test', '416 555 0107', 'Inquiry']) {
    assert.ok(textContent(card).includes(detail))
  }
  assert.deepEqual(
    elements(card).filter((element) => element.type === 'time').map((element) => element.props.dateTime),
    [lead.created_at, '2027-09-07'],
  )
  const sendButton = elements(card).find((element) => (
    element.type === 'Button' && textContent(element) === 'Send Enrollment Offer'
  ))
  assert.ok(sendButton)
  await sendButton.props.onClick()
  assert.ok(textContent(renderCard()).includes('Offer sent'))
  assert.equal(tables.invitations.length, 1)
  const [invitation] = tables.invitations
  assert.equal(invitation.email, lead.parent_email)
  assert.equal(invitation.role, 'parent')
  assert.equal(invitation.created_by, 'operator-one')
  assert.equal(invitation.school_id, packet.school_id)
  assert.ok(invitation.emailed_at)
  assert.equal(emailed.length, 1)
  assert.equal(emailed[0].to, lead.parent_email)
  assert.equal(emailed[0].subject, 'Enrollment offer from Maple Microschool')
  const [enrollmentLink, joinLink] = emailed[0].text.match(/https:\/\/[^\s]+/g)
  const join = new URL(joinLink)
  assert.equal(join.pathname, '/join')
  assert.equal(enrollmentLink, `${origin}/enrol/${token}`)
  assert.equal(crypto.createHash('sha256').update(join.searchParams.get('token')).digest('hex'), invitation.token_hash)
  const [offered] = await review.listApplications(admin, packet.school_id)
  assert.equal(offered.status, 'offer_sent')
  assert.equal(offered.family_id, invitation.family_id)
  assert.ok(offered.reviewed_at)
  const retry = await offer(lead.id, packet.school_id)
  assert.equal(retry.status, 200)
  assert.equal((await retry.json()).status, 'offer_sent')
  assert.equal(emailed.length, 1)
})

test('closed full applications keep public intake open and failed delivery leaves an inquiry retryable', async (t) => {
  useTestInviteSecret(t)
  let providerReady = false
  const { tables, submit, offer, emailed } = setup({
    sendEmail: async () => providerReady ? { sent: true } : { sent: false, message: 'Email is unavailable.' },
  })
  tables.enrolment_forms[0].is_open = false
  assert.equal((await submit()).status, 200)
  const [lead] = tables.enrolment_applications
  assert.equal((await offer(lead.id, packet.school_id)).status, 409)
  assert.equal(lead.status, 'inquiry')
  assert.equal(emailed.length, 0)
  assert.equal(tables.invitations.length, 0)

  tables.enrolment_forms[0].is_open = true
  const failed = await offer(lead.id, packet.school_id)
  assert.equal(failed.status, 503)
  assert.equal(lead.status, 'inquiry')
  assert.equal(emailed.length, 1)
  assert.equal(tables.invitations.length, 1)
  assert.equal(tables.invitations[0].emailed_at, undefined)

  providerReady = true
  const retry = await offer(lead.id, packet.school_id)
  assert.equal(retry.status, 200)
  assert.equal(lead.status, 'offer_sent')
  assert.equal(tables.families.length, 1)
  assert.equal(tables.invitations.length, 1)
  assert.equal(emailed.length, 2)
  assert.deepEqual(emailed[0], emailed[1])
})
