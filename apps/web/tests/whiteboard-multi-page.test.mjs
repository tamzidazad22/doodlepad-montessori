import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const wb = loadTypescript(file('src/lib/whiteboard.ts'))
const deck = loadTypescript(file('src/components/whiteboard/WhiteboardPagesDeck.tsx'))

const stroke = (id, extra = {}) => ({
  id,
  type: 'stroke',
  tool: 'pen',
  color: '#0f172a',
  width: 4,
  points: [10, 20, 30, 40],
  ...extra,
})

// =================================================================================================
// 1. deserializeBoard with multi-page `pages` array
// =================================================================================================

test('deserializeBoard: preserves valid pages array with objects, titles, and dimensions', () => {
  const input = {
    template: 'blank',
    objects: [stroke('obj-root')],
    pages: [
      {
        id: 'p-1',
        title: 'Introduction',
        backgroundUrl: 'https://example.com/bg1.png',
        objects: [stroke('obj-1')],
        width: 1600,
        height: 900,
      },
      {
        id: 'p-2',
        title: 'Problem Statement',
        backgroundUrl: null,
        objects: [stroke('obj-2'), stroke('obj-3')],
        width: 850,
        height: 1100,
      },
    ],
  }

  const doc = wb.deserializeBoard(input)
  assert.equal(doc.pages?.length, 2)
  assert.equal(doc.pages[0].id, 'p-1')
  assert.equal(doc.pages[0].title, 'Introduction')
  assert.equal(doc.pages[0].backgroundUrl, 'https://example.com/bg1.png')
  assert.equal(doc.pages[0].objects.length, 1)
  assert.equal(doc.pages[0].width, 1600)
  assert.equal(doc.pages[0].height, 900)

  assert.equal(doc.pages[1].id, 'p-2')
  assert.equal(doc.pages[1].title, 'Problem Statement')
  assert.equal(doc.pages[1].backgroundUrl, null)
  assert.equal(doc.pages[1].objects.length, 2)
  assert.equal(doc.pages[1].width, 850)
  assert.equal(doc.pages[1].height, 1100)
})

test('deserializeBoard: backward compatibility when pages is missing or empty', () => {
  const singleDoc = wb.deserializeBoard({
    template: 'blank',
    objects: [stroke('s1'), stroke('s2')],
    backgroundUrl: 'https://example.com/single.png',
  })
  assert.equal(singleDoc.pages, undefined)
  assert.equal(singleDoc.objects.length, 2)
  assert.equal(singleDoc.backgroundUrl, 'https://example.com/single.png')

  const emptyPagesDoc = wb.deserializeBoard({
    template: 'blank',
    objects: [stroke('s3')],
    pages: [],
  })
  assert.equal(emptyPagesDoc.pages, undefined)
  assert.equal(emptyPagesDoc.objects.length, 1)
})

test('deserializeBoard: caps pages at 200 maximum', () => {
  const rawPages = Array.from({ length: 250 }, (_, i) => ({
    id: `page-${i + 1}`,
    title: `Page ${i + 1}`,
    objects: [stroke(`obj-${i + 1}`)],
  }))

  const doc = wb.deserializeBoard({ template: 'blank', objects: [], pages: rawPages })
  assert.equal(doc.pages?.length, 200)
  assert.equal(doc.pages[0].id, 'page-1')
  assert.equal(doc.pages[199].id, 'page-200')
})

test('deserializeBoard: sanitizes invalid objects inside pages', () => {
  const doc = wb.deserializeBoard({
    template: 'blank',
    objects: [],
    pages: [
      {
        id: 'p-dirty',
        objects: [
          stroke('valid-1'),
          null,
          { invalid: 'malformed object' },
          { type: 'unsupported_type', id: 'bad-1' },
          stroke('valid-2'),
        ],
      },
    ],
  })

  assert.equal(doc.pages?.length, 1)
  assert.equal(doc.pages[0].objects.length, 2)
  assert.equal(doc.pages[0].objects[0].id, 'valid-1')
  assert.equal(doc.pages[0].objects[1].id, 'valid-2')
})

test('deserializeBoard: bounds width and height between 200 and 5000 and rounds floats', () => {
  const doc = wb.deserializeBoard({
    template: 'blank',
    objects: [],
    pages: [
      { id: 'p-under', width: 50, height: 120, objects: [] },
      { id: 'p-over', width: 99999, height: 88888, objects: [] },
      { id: 'p-float', width: 1600.4, height: 899.8, objects: [] },
      { id: 'p-nan', width: 'wide', height: null, objects: [] },
    ],
  })

  assert.equal(doc.pages?.length, 4)
  assert.equal(doc.pages[0].width, 200)
  assert.equal(doc.pages[0].height, 200)
  assert.equal(doc.pages[1].width, 5000)
  assert.equal(doc.pages[1].height, 5000)
  assert.equal(doc.pages[2].width, 1600)
  assert.equal(doc.pages[2].height, 900)
  assert.equal(doc.pages[3].width, undefined)
  assert.equal(doc.pages[3].height, undefined)
})

test('deserializeBoard: falls back to generated page ID and trims title', () => {
  const doc = wb.deserializeBoard({
    template: 'blank',
    objects: [],
    pages: [
      { id: '', title: '   Trimmed Title   ', objects: [] },
      { id: null, title: 'A'.repeat(200), objects: [] },
      'invalid-non-object-page',
    ],
  })

  assert.equal(doc.pages?.length, 2)
  assert.equal(doc.pages[0].id, 'page-1')
  assert.equal(doc.pages[0].title, 'Trimmed Title')
  assert.equal(doc.pages[1].id, 'page-2')
  assert.equal(doc.pages[1].title?.length, 120)
})

// =================================================================================================
// 2. clampPageIndex and navigatePage boundary conditions
// =================================================================================================

test('clampPageIndex: clamps values within [0, total - 1]', () => {
  assert.equal(deck.clampPageIndex(-5, 10), 0)
  assert.equal(deck.clampPageIndex(0, 10), 0)
  assert.equal(deck.clampPageIndex(4, 10), 4)
  assert.equal(deck.clampPageIndex(9, 10), 9)
  assert.equal(deck.clampPageIndex(15, 10), 9)
  assert.equal(deck.clampPageIndex(0, 0), 0)
  assert.equal(deck.clampPageIndex(5, -1), 0)
})

test('navigatePage: handles prev and next with boundary constraints', () => {
  const total = 4
  // prev
  assert.equal(deck.navigatePage(0, 'prev', total), 0)
  assert.equal(deck.navigatePage(2, 'prev', total), 1)
  assert.equal(deck.navigatePage(3, 'prev', total), 2)

  // next
  assert.equal(deck.navigatePage(0, 'next', total), 1)
  assert.equal(deck.navigatePage(2, 'next', total), 3)
  assert.equal(deck.navigatePage(3, 'next', total), 3)
})

// =================================================================================================
// 3. insertDeckPages ('append' vs 'after_current')
// =================================================================================================

test('insertDeckPages: append mode appends pages to the end and focuses first inserted page', () => {
  const initial = [
    { id: 'p1', title: 'Page 1', objects: [] },
    { id: 'p2', title: 'Page 2', objects: [] },
  ]
  const toInsert = [
    { id: 'p3', title: 'Page 3', objects: [] },
    { id: 'p4', title: 'Page 4', objects: [] },
  ]

  const result = deck.insertDeckPages(initial, toInsert, 'append', 0)
  assert.equal(result.pages.length, 4)
  assert.deepEqual(result.pages.map((p) => p.id), ['p1', 'p2', 'p3', 'p4'])
  assert.equal(result.activeIndex, 2)
})

test('insertDeckPages: after_current mode inserts immediately after activeIndex', () => {
  const initial = [
    { id: 'p1', title: 'Page 1', objects: [] },
    { id: 'p2', title: 'Page 2', objects: [] },
    { id: 'p3', title: 'Page 3', objects: [] },
  ]
  const toInsert = [
    { id: 'p-new-a', title: 'New A', objects: [] },
    { id: 'p-new-b', title: 'New B', objects: [] },
  ]

  // Insert after activeIndex = 1 (after 'p2')
  const result = deck.insertDeckPages(initial, toInsert, 'after_current', 1)
  assert.equal(result.pages.length, 5)
  assert.deepEqual(result.pages.map((p) => p.id), ['p1', 'p2', 'p-new-a', 'p-new-b', 'p3'])
  assert.equal(result.activeIndex, 2)
})

test('insertDeckPages: no-op when inserting empty array', () => {
  const initial = [{ id: 'p1', title: 'Page 1', objects: [] }]
  const result = deck.insertDeckPages(initial, [], 'append', 0)
  assert.equal(result.pages.length, 1)
  assert.equal(result.activeIndex, 0)
})

// =================================================================================================
// 4. duplicateDeckPage, deleteDeckPage, moveDeckPage
// =================================================================================================

test('duplicateDeckPage: clones page with unique ID and focuses duplicate', () => {
  const pages = [
    { id: 'p1', title: 'Lesson Intro', objects: [stroke('s1')], backgroundUrl: 'bg.png', width: 1600, height: 900 },
    { id: 'p2', title: 'Exercise', objects: [], width: 1600, height: 900 },
  ]

  const result = deck.duplicateDeckPage(pages, 0)
  assert.equal(result.pages.length, 3)
  assert.equal(result.pages[0].id, 'p1')
  assert.notEqual(result.pages[1].id, 'p1')
  assert.match(result.pages[1].title, /Lesson Intro copy/i)
  assert.equal(result.pages[1].objects.length, 1)
  assert.equal(result.pages[1].backgroundUrl, 'bg.png')
  assert.equal(result.activeIndex, 1)
})

test('deleteDeckPage: deletes page and clamps activeIndex', () => {
  const pages = [
    { id: 'p1', title: 'Page 1', objects: [] },
    { id: 'p2', title: 'Page 2', objects: [] },
    { id: 'p3', title: 'Page 3', objects: [] },
  ]

  // Delete middle page
  const res1 = deck.deleteDeckPage(pages, 1, 1)
  assert.equal(res1.pages.length, 2)
  assert.deepEqual(res1.pages.map((p) => p.id), ['p1', 'p3'])
  assert.equal(res1.activeIndex, 1)

  // Delete last page while active is at the end
  const res2 = deck.deleteDeckPage(pages, 2, 2)
  assert.equal(res2.pages.length, 2)
  assert.deepEqual(res2.pages.map((p) => p.id), ['p1', 'p2'])
  assert.equal(res2.activeIndex, 1)
})

test('deleteDeckPage: maintains minimum 1 page invariant', () => {
  const single = [{ id: 'p-only', title: 'Only Page', objects: [stroke('keep')] }]
  const result = deck.deleteDeckPage(single, 0, 0)
  assert.equal(result.pages.length, 1)
  assert.equal(result.pages[0].id, 'p-only')
  assert.equal(result.activeIndex, 0)
})

test('moveDeckPage: moves left or right and updates activeIndex', () => {
  const pages = [
    { id: 'p1', title: 'Page 1', objects: [] },
    { id: 'p2', title: 'Page 2', objects: [] },
    { id: 'p3', title: 'Page 3', objects: [] },
  ]

  // Move p2 right
  const resRight = deck.moveDeckPage(pages, 1, 'right', 1)
  assert.deepEqual(resRight.pages.map((p) => p.id), ['p1', 'p3', 'p2'])
  assert.equal(resRight.activeIndex, 2)

  // Move p2 left back to middle
  const resLeft = deck.moveDeckPage(resRight.pages, 2, 'left', 2)
  assert.deepEqual(resLeft.pages.map((p) => p.id), ['p1', 'p2', 'p3'])
  assert.equal(resLeft.activeIndex, 1)

  // Move at boundary is no-op
  const atLeftBoundary = deck.moveDeckPage(pages, 0, 'left', 0)
  assert.deepEqual(atLeftBoundary.pages.map((p) => p.id), ['p1', 'p2', 'p3'])
  assert.equal(atLeftBoundary.activeIndex, 0)

  const atRightBoundary = deck.moveDeckPage(pages, 2, 'right', 2)
  assert.deepEqual(atRightBoundary.pages.map((p) => p.id), ['p1', 'p2', 'p3'])
  assert.equal(atRightBoundary.activeIndex, 2)
})

// =================================================================================================
// 5. buildSelectivePushPayload for 'all' vs 'current'
// =================================================================================================

test('buildSelectivePushPayload: all pages selection includes full packet', () => {
  const pages = [
    { id: 'p1', title: 'P1', objects: [stroke('o1')], backgroundUrl: 'bg1.png' },
    { id: 'p2', title: 'P2', objects: [stroke('o2')], backgroundUrl: 'bg2.png' },
    { id: 'p3', title: 'P3', objects: [stroke('o3')], backgroundUrl: null },
  ]

  const payload = deck.buildSelectivePushPayload(pages, 1, 'all')
  assert.equal(payload.pages.length, 3)
  assert.deepEqual(payload.pages.map((p) => p.id), ['p1', 'p2', 'p3'])
  // Root objects & background come from active page (p2)
  assert.equal(payload.objects.length, 1)
  assert.equal(payload.objects[0].id, 'o2')
  assert.equal(payload.backgroundUrl, 'bg2.png')
})

test('buildSelectivePushPayload: current page selection isolates active slide', () => {
  const pages = [
    { id: 'p1', title: 'P1', objects: [stroke('o1')], backgroundUrl: 'bg1.png' },
    { id: 'p2', title: 'P2', objects: [stroke('o2')], backgroundUrl: 'bg2.png' },
    { id: 'p3', title: 'P3', objects: [stroke('o3')], backgroundUrl: null },
  ]

  const payload = deck.buildSelectivePushPayload(pages, 2, 'current')
  assert.equal(payload.pages.length, 1)
  assert.equal(payload.pages[0].id, 'p3')
  assert.equal(payload.objects.length, 1)
  assert.equal(payload.objects[0].id, 'o3')
  assert.equal(payload.backgroundUrl, null)
})

// =================================================================================================
// 6. PAGE_PRESETS dimensions
// =================================================================================================

test('PAGE_PRESETS: defines 16:9 widescreen, US Letter Portrait, and US Letter Landscape', () => {
  assert.ok(deck.PAGE_PRESETS)
  assert.equal(deck.PAGE_PRESETS['16:9']?.width, 1600)
  assert.equal(deck.PAGE_PRESETS['16:9']?.height, 900)

  assert.equal(deck.PAGE_PRESETS['letter-portrait']?.width, 850)
  assert.equal(deck.PAGE_PRESETS['letter-portrait']?.height, 1100)

  assert.equal(deck.PAGE_PRESETS['letter-landscape']?.width, 1100)
  assert.equal(deck.PAGE_PRESETS['letter-landscape']?.height, 850)
})

// =================================================================================================
// 7. Serialization and deserialization roundtrip
// =================================================================================================

test('serializeWhiteboardDeck / deserializeWhiteboardDeck: round-trips correctly', () => {
  const pages = [
    { id: 'page-1', title: 'Slide 1', objects: [stroke('s1')], width: 1600, height: 900 },
    { id: 'page-2', title: 'Slide 2', objects: [], backgroundUrl: 'test.jpg', width: 850, height: 1100 },
  ]

  const serialized = deck.serializeWhiteboardDeck(pages)
  assert.equal(typeof serialized, 'string')
  const deserialized = deck.deserializeWhiteboardDeck(serialized)
  assert.equal(deserialized.length, 2)
  assert.equal(deserialized[0].id, 'page-1')
  assert.equal(deserialized[0].title, 'Slide 1')
  assert.equal(deserialized[1].backgroundUrl, 'test.jpg')
})
