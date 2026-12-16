import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  extractSlateSlideInfo,
  getSlideBoardDoc,
  formatSlidePageBadge,
} from '../src/lib/assignment-slate-slides.ts'

const clientSource = readFileSync(
  'src/app/(dashboard)/assignments/AssignmentsClient.tsx',
  'utf8'
)

test('extractSlateSlideInfo: extracts activeSlideIndex (0-based to 1-based page) and pageCount from boardDoc.slides', () => {
  const boardDoc = {
    activeSlideIndex: 2,
    slides: [
      { id: 'slide-0', backgroundUrl: 'https://example.com/page1.png', objects: [{ type: 'path' }] },
      { id: 'slide-1', backgroundUrl: 'https://example.com/page2.png', objects: [] },
      { id: 'slide-2', backgroundUrl: 'https://example.com/page3.png', objects: [{ type: 'text' }, { type: 'path' }] },
      { id: 'slide-3', backgroundUrl: 'https://example.com/page4.png', objects: [] },
    ],
  }

  const info = extractSlateSlideInfo(boardDoc)
  assert.equal(info.pageCount, 4)
  assert.equal(info.activeSlideIndex, 2)
  assert.equal(info.currentPage, 3) // 1-based page
  assert.equal(info.hasMultiplePages, true)
  assert.equal(info.workedSlideCount, 2)
  assert.equal(info.totalStrokes, 3)
})

test('extractSlateSlideInfo: supports alternative pages array and activePageIndex', () => {
  const boardDoc = {
    activePageIndex: 1,
    pages: [
      { backgroundUrl: 'https://example.com/doc1.png', objects: [] },
      { backgroundUrl: 'https://example.com/doc2.png', objects: [{ type: 'drawing' }] },
    ],
  }

  const info = extractSlateSlideInfo(boardDoc)
  assert.equal(info.pageCount, 2)
  assert.equal(info.activeSlideIndex, 1)
  assert.equal(info.currentPage, 2)
  assert.equal(info.hasMultiplePages, true)
  assert.equal(info.workedSlideCount, 1)
  assert.equal(info.totalStrokes, 1)
})

test('extractSlateSlideInfo: handles JSON-serialized string board_doc safely', () => {
  const boardDocString = JSON.stringify({
    activeSlideIndex: 0,
    slides: [
      { id: 's1', objects: [] },
      { id: 's2', objects: [{ type: 'line' }] },
    ],
  })

  const info = extractSlateSlideInfo(boardDocString)
  assert.equal(info.pageCount, 2)
  assert.equal(info.activeSlideIndex, 0)
  assert.equal(info.currentPage, 1)
  assert.equal(info.hasMultiplePages, true)
  assert.equal(info.workedSlideCount, 1)
})

test('extractSlateSlideInfo: clamps out-of-bounds activeSlideIndex gracefully', () => {
  const boardDoc = {
    activeSlideIndex: 99,
    slides: [{ objects: [] }, { objects: [] }],
  }

  const info = extractSlateSlideInfo(boardDoc)
  assert.equal(info.activeSlideIndex, 1)
  assert.equal(info.currentPage, 2)

  const negativeDoc = {
    activeSlideIndex: -5,
    slides: [{ objects: [] }, { objects: [] }],
  }
  const negativeInfo = extractSlateSlideInfo(negativeDoc)
  assert.equal(negativeInfo.activeSlideIndex, 0)
  assert.equal(negativeInfo.currentPage, 1)
})

test('extractSlateSlideInfo fallback: handles empty, null, or undefined slides gracefully as single-page', () => {
  // undefined / null
  const nullInfo = extractSlateSlideInfo(null)
  assert.equal(nullInfo.pageCount, 1)
  assert.equal(nullInfo.activeSlideIndex, 0)
  assert.equal(nullInfo.currentPage, 1)
  assert.equal(nullInfo.hasMultiplePages, false)
  assert.equal(nullInfo.workedSlideCount, 0)

  // Empty object
  const emptyObjInfo = extractSlateSlideInfo({})
  assert.equal(emptyObjInfo.pageCount, 1)
  assert.equal(emptyObjInfo.currentPage, 1)
  assert.equal(emptyObjInfo.hasMultiplePages, false)

  // Empty slides array
  const emptySlidesInfo = extractSlateSlideInfo({ slides: [], objects: [{ type: 'rect' }] })
  assert.equal(emptySlidesInfo.pageCount, 1)
  assert.equal(emptySlidesInfo.currentPage, 1)
  assert.equal(emptySlidesInfo.hasMultiplePages, false)
  assert.equal(emptySlidesInfo.totalStrokes, 1)
})

test('extractSlateSlideInfo: falls back to templateMaterials when slides array is missing', () => {
  const templateMaterials = [
    { id: 'mat-1', url: 'https://example.com/worksheet-p1.pdf' },
    { id: 'mat-2', url: 'https://example.com/worksheet-p2.pdf' },
    { id: 'mat-3', url: 'https://example.com/worksheet-p3.pdf' },
  ]

  const boardDoc = {
    backgroundUrl: 'https://example.com/worksheet-p2.pdf',
    objects: [{ type: 'path' }],
  }

  const info = extractSlateSlideInfo(boardDoc, templateMaterials)
  assert.equal(info.pageCount, 3)
  assert.equal(info.activeSlideIndex, 1)
  assert.equal(info.currentPage, 2)
  assert.equal(info.hasMultiplePages, true)
  assert.equal(info.workedSlideCount, 1)
  assert.equal(info.slides[1].objects.length, 1)
  assert.equal(info.slides[0].objects.length, 0)
})

test('getSlideBoardDoc: creates single slide doc preserving slide-specific background and objects', () => {
  const rootBoardDoc = {
    template: 'grid',
    activeSlideIndex: 0,
    slides: [
      { id: 's0', backgroundUrl: 'https://example.com/page0.png', objects: [{ id: 'obj-0' }] },
      { id: 's1', backgroundUrl: 'https://example.com/page1.png', objects: [{ id: 'obj-1' }, { id: 'obj-2' }] },
    ],
  }

  // Requesting slide 1
  const slide1Doc = getSlideBoardDoc(rootBoardDoc, 1)
  assert.equal(slide1Doc.activeSlideIndex, 1)
  assert.equal(slide1Doc.backgroundUrl, 'https://example.com/page1.png')
  assert.equal(slide1Doc.objects.length, 2)
  assert.equal(slide1Doc.objects[0].id, 'obj-1')

  // Requesting out of bounds index
  const clampedDoc = getSlideBoardDoc(rootBoardDoc, 10)
  assert.equal(clampedDoc.activeSlideIndex, 1)
  assert.equal(clampedDoc.backgroundUrl, 'https://example.com/page1.png')
})

test('formatSlidePageBadge: formats badges correctly for active and inactive students', () => {
  const multiPageInfo = {
    slides: [],
    activeSlideIndex: 1,
    currentPage: 2,
    pageCount: 5,
    hasMultiplePages: true,
    workedSlideCount: 1,
    totalStrokes: 2,
  }

  assert.equal(formatSlidePageBadge(multiPageInfo, 'active'), 'Active on Page 2')
  assert.equal(formatSlidePageBadge(multiPageInfo, 'idle'), 'Page 2 of 5')

  const singlePageInfo = {
    slides: [],
    activeSlideIndex: 0,
    currentPage: 1,
    pageCount: 1,
    hasMultiplePages: false,
    workedSlideCount: 1,
    totalStrokes: 1,
  }

  assert.equal(formatSlidePageBadge(singlePageInfo, 'active'), 'Active on Page 1')
  assert.equal(formatSlidePageBadge(singlePageInfo, 'idle'), 'Page 1 of 1')
})

test('AssignmentsClient source verification: integrates multi-slide controls in Live Student Screens & SpeedGrader', () => {
  // 1. Live screens grid & slide view page badges and mini slide switcher
  assert.match(clientSource, /extractSlateSlideInfo/)
  assert.match(clientSource, /cardSlideIndices/)
  assert.match(clientSource, /Active on Page/)
  assert.match(clientSource, /safeCardSlideIndex/)
  assert.match(clientSource, /setCardSlideIndices/)

  // 2. Collab Inspect & Grade modal multi-slide pagination and filmstrip
  assert.match(clientSource, /collabInspectSlideIndex/)
  assert.match(clientSource, /Prev Slide/)
  assert.match(clientSource, /Next Slide/)
  assert.match(clientSource, /Current page: Student is here/)
  assert.match(clientSource, /getSlideBoardDoc/)

  // 3. SpeedGraderSlateReview multi-slide support
  assert.match(clientSource, /function SpeedGraderSlateReview/)
  assert.match(clientSource, /selectedSlideIndex/)
  assert.match(clientSource, /isStudentActiveSlide/)
  assert.match(clientSource, /Slide \{safeSlideIndex \+ 1\} of \{slideInfo\.pageCount\}/)
})
