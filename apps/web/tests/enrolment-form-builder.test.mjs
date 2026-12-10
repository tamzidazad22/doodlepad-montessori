import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createElement, isValidElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadTypescript } from './helpers/load-typescript.mjs'

const require = createRequire(import.meta.url)
const source = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))
const loadLibrary = (name, dependencies) => loadTypescript(source(`lib/${name}.ts`), dependencies)
const enrolment = loadLibrary('enrolment', {
  '@/lib/families': { EMAIL_PATTERN: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
})
const customQuestions = loadLibrary('enrolment-custom-questions')
const formTemplates = loadLibrary('form-templates')
const formBuilder = loadLibrary('enrolment-form-builder', {
  '@/lib/enrolment': enrolment,
  './enrolment': enrolment,
})
const { CORE_QUESTION_SECTIONS } = formBuilder
const jsxRuntime = require('react/jsx-runtime')
const utils = loadLibrary('utils', {
  clsx: require('clsx'),
  'tailwind-merge': require('tailwind-merge'),
})
const uiDependencies = {
  react: require('react'),
  'react/jsx-runtime': jsxRuntime,
  '@radix-ui/react-slot': require('@radix-ui/react-slot'),
  'class-variance-authority': require('class-variance-authority'),
  '@/lib/utils': utils,
}
const ui = Object.fromEntries(['badge', 'button', 'textarea'].map((name) => [
  `@/components/ui/${name}`,
  loadTypescript(source(`components/ui/${name}.tsx`), uiDependencies),
]))

function elementText(node) {
  if (Array.isArray(node)) return node.map(elementText).join('')
  if (isValidElement(node)) return elementText(node.props.children)
  return typeof node === 'string' || typeof node === 'number' ? String(node) : ''
}

function descendants(node) {
  if (Array.isArray(node)) return node.flatMap(descendants)
  if (isValidElement(node)) return [node, ...descendants(node.props.children)]
  return []
}

function mountEnrolment() {
  const state = []
  let stateIndex = 0
  let elements = []
  function capture(create) {
    return (...args) => {
      const element = create(...args)
      elements.push(element)
      return element
    }
  }

  // Use the actual server-rendered components and invoke their JSX handlers
  // directly so this test can drive the form without a browser or DOM package.
  const dependencies = {
    ...ui,
    react: {
      useMemo: (calculate) => calculate(),
      useState(initial) {
        const index = stateIndex++
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial
        return [state[index], (value) => {
          state[index] = typeof value === 'function' ? value(state[index]) : value
        }]
      },
    },
    'react/jsx-runtime': {
      ...jsxRuntime,
      jsx: capture(jsxRuntime.jsx),
      jsxs: capture(jsxRuntime.jsxs),
    },
    'lucide-react': require('lucide-react'),
    '@/lib/enrolment': enrolment,
    '@/lib/enrolment-custom-questions': customQuestions,
    '@/lib/enrolment-form-builder': formBuilder,
    '@/lib/form-templates': formTemplates,
  }
  const dashboard = 'app/(dashboard)/enrolment'
  const { default: EnrolmentClient } = loadTypescript(source(`${dashboard}/EnrolmentClient.tsx`), {
    ...dependencies,
    './FormQuestions': loadTypescript(source(`${dashboard}/FormQuestions.tsx`), dependencies),
  })

  function render() {
    stateIndex = 0
    elements = []
    return renderToStaticMarkup(createElement(EnrolmentClient, {
      initialForm: { id: 'form-1', token: 'example', is_open: true, activities: [] },
      initialApplications: [],
      initialSettings: customQuestions.defaultEnrolmentSettings('school-1'),
      grades: [],
      currency: 'CAD',
    }))
  }

  function control(handler, matches, description) {
    const matchesFound = elements.filter(({ props }) => typeof props[handler] === 'function' && matches(props))
    assert.equal(matchesFound.length, 1, `Expected one control for ${description}`)
    return matchesFound[0]
  }

  return {
    render,
    click(label) {
      const { props } = control('onClick', (props) => (
        props['aria-label'] === label || elementText(props.children).trim() === label
      ), label)
      return props.onClick()
    },
    change(label, target, questionLabel) {
      const row = questionLabel && elements.find((element) => element.type === 'details'
        && descendants(element.props.children).some(({ props }) => props.label === questionLabel))
      if (questionLabel) assert.ok(row, `Expected a row for ${questionLabel}`)
      const fields = (row ? descendants(row) : elements).filter((element) => element.type === 'label'
        && (elementText(element.props.children).trim().startsWith(label)
          || descendants(element.props.children).some(({ props }) => props['aria-label'] === label)))
      assert.equal(fields.length, 1, `Expected one field labeled ${label}`)
      const input = fields[0].props.children.find((child) => typeof child?.props?.onChange === 'function')
      assert.ok(input, `Expected a change handler for ${label}`)
      input.props.onChange({
        target: typeof target === 'function' ? target(input.props) : target,
      })
    },
    coreSections() {
      return elements.filter((element) => element.type === 'section'
        && descendants(element.props.children).some(({ props }) => props.section))
    },
    coreSummaries() {
      return elements.filter((element) => element.props.core === true)
    },
  }
}

const openForm = (view) => {
  view.render()
  view.click('Application FormOpen')
  return view.render()
}

test('Application Form renders the six core question sets with type, status, and lock badges', () => {
  assert.deepEqual(CORE_QUESTION_SECTIONS.map(({ id }) => id), [
    'guardian', 'child', 'health', 'contacts', 'activities', 'agreements',
  ])
  const view = mountEnrolment()
  assert.match(openForm(view), /aria-pressed="true"[^>]*><span>Application Form<\/span>/)
  const sections = view.coreSections()
  const summaries = view.coreSummaries()
  const types = {
    text: 'Short text',
    textarea: 'Long text',
    select: 'Dropdown',
    checkbox: 'Checkbox',
    email: 'Email',
    tel: 'Phone',
    date: 'Date',
  }
  const questions = CORE_QUESTION_SECTIONS.flatMap(({ questions }) => questions)
  assert.equal(summaries.length, questions.length)
  assert.equal(new Set(questions.map(({ id }) => id)).size, questions.length)
  assert.ok(questions.some(({ locked }) => locked), 'At least one field is locked')
  assert.ok(questions.some(({ required }) => !required), 'At least one field is optional')

  const representativeIds = [
    'parent_email', 'child_date_of_birth', 'child_allergies',
    'emergency_contacts', 'child_consented_activities', 'signed_name',
  ]
  assert.equal(sections.length, representativeIds.length)
  for (const [index, section] of CORE_QUESTION_SECTIONS.entries()) {
    assert.ok(section.questions.some(({ id }) => id === representativeIds[index]), section.id)
    const html = renderToStaticMarkup(sections[index])
    assert.ok(html.includes(`>${renderToStaticMarkup(section.title)}</h2>`), section.id)
    for (const { label, id } of section.questions) {
      const displayedLabel = id === 'child_photo' ? 'Student Photo' : label
      assert.ok(html.includes(`>${renderToStaticMarkup(displayedLabel)}<`), id)
    }
  }
  for (const [index, question] of questions.entries()) {
    const summary = renderToStaticMarkup(summaries[index])
    const displayedLabel = question.id === 'child_photo' ? 'Student Photo' : question.label
    assert.ok(summary.includes(renderToStaticMarkup(displayedLabel)), question.id)
    assert.ok(summary.includes(`>${types[question.type] ?? question.type.replace(/[-_]/g, ' ')}<`), question.id)
    assert.ok(summary.includes(`>${question.required ? 'Required' : 'Optional'}<`), question.id)
    assert.match(summary, />Core</, question.id)
    assert.equal(summary.includes('>Locked<'), Boolean(question.locked), question.id)
  }

  const childSection = renderToStaticMarkup(sections[1])
  assert.match(childSection, />State Licensing \/ Compliance</)
  assert.match(childSection, /aria-label="Require Student Photo"/)
})

test('Application Form exposes and updates the Student Photo required toggle', () => {
  const view = mountEnrolment()
  const initial = openForm(view)
  assert.match(initial, />Student Photo</)
  assert.match(initial, /aria-label="Require Student Photo"/)

  view.change('Require Student Photo', { checked: true })
  const required = view.render()
  const studentPhoto = view.coreSummaries().find((summary) => summary.props.label === 'Student Photo')
  assert.ok(studentPhoto, 'Expected the Student Photo core-field summary')
  assert.equal(studentPhoto.props.required, true)
  assert.match(required, /aria-label="Require Student Photo"[^>]*checked=""/)
})

test('Application Form saves custom question edits, set membership, and deletions', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const settings = customQuestions.defaultEnrolmentSettings('school-1')
  const fetch = t.mock.method(globalThis, 'fetch', async (url, request) => {
    if (url === '/api/enrolment') {
      return Response.json({ form: { id: 'form-1', token: 'example', is_open: true, activities: [] } })
    }
    assert.equal(url, '/api/enrolment/settings')
    assert.equal(request.method, 'PATCH')
    return Response.json({ settings: { ...settings, ...JSON.parse(request.body) } })
  })
  const view = mountEnrolment()
  assert.match(openForm(view), /No additional questions yet/)
  view.click('Add question set')
  view.render()
  view.change('Set title', { value: 'Pickup preferences' })
  view.render()

  view.click('Add question to Additional questions')
  view.render()
  view.change('Question label', { value: 'Preferred pickup time' })
  view.render()
  view.change('Question type', { value: 'select' })
  view.render()
  view.change('Dropdown options', { value: '3 p.m.\n4 p.m.' })
  view.render()
  view.change('Required', { checked: true }, 'Preferred pickup time')
  view.render()
  let setId
  view.change('Question set', ({ children }) => {
    const option = descendants(children).find((element) => elementText(element) === 'Pickup preferences')
    assert.ok(option, 'Expected the newly created set as an option')
    setId = option.props.value
    return { value: setId }
  })
  const edited = view.render()
  assert.match(edited, />Preferred pickup time</)
  assert.match(edited, />Pickup preferences</)
  assert.match(edited, /aria-label="Delete question Preferred pickup time"/)

  const dietaryPreset = customQuestions.STARTER_INTAKE_QUESTIONS.find(({ id }) => id === 'dietary-restrictions')
  view.click(`Add ${dietaryPreset.label} to Health and care`)
  const withPreset = view.render()
  assert.ok(withPreset.includes(`aria-label="Delete question ${dietaryPreset.label}"`))
  view.click(`Delete question ${dietaryPreset.label}`)
  assert.ok(!view.render().includes(`aria-label="Delete question ${dietaryPreset.label}"`))

  await view.click('Save form changes')
  assert.match(view.render(), /Form settings saved/)
  const settingsRequests = fetch.mock.calls.filter(({ arguments: [url] }) => url === '/api/enrolment/settings')
  assert.equal(settingsRequests.length, 1)
  const [, request] = settingsRequests[0].arguments
  const saved = JSON.parse(request.body)
  assert.deepEqual(saved.form_builder.question_sets, [{ id: setId, title: 'Pickup preferences' }])
  assert.equal(saved.custom_questions.length, 1)
  const [{ id, ...question }] = saved.custom_questions
  assert.ok(id)
  assert.deepEqual(question, {
    label: 'Preferred pickup time',
    type: 'select',
    required: true,
    options: ['3 p.m.', '4 p.m.'],
    set_id: setId,
  })
})
