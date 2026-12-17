import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')

const td = loadTypescript(path.join(root, 'src/lib/template-doctor.ts'))
const {
  extractGoogleDriveFileId,
  detectTemplateType,
  getMaterialPdfUrl,
  isConvertibleToSlate,
} = td

test('extractGoogleDriveFileId correctly extracts Google Drive IDs', () => {
  const slidesUrl = 'https://docs.google.com/presentation/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#slide=id.p'
  assert.equal(extractGoogleDriveFileId(slidesUrl), '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms')

  const docsUrl = 'https://docs.google.com/document/d/195j9eDD3ccHL23q20I1YEvv4iZrYxTspS2jE5P_v40U/edit'
  assert.equal(extractGoogleDriveFileId(docsUrl), '195j9eDD3ccHL23q20I1YEvv4iZrYxTspS2jE5P_v40U')

  const sheetsUrl = 'https://docs.google.com/spreadsheets/d/1qpyC0XzvGhL2TspS2jE5P_v40Uq20I1YEvv4iZrYxTs/edit'
  assert.equal(extractGoogleDriveFileId(sheetsUrl), '1qpyC0XzvGhL2TspS2jE5P_v40Uq20I1YEvv4iZrYxTs')

  const drawingsUrl = 'https://docs.google.com/drawings/d/1DrawId123456789_xyz/edit'
  assert.equal(extractGoogleDriveFileId(drawingsUrl), '1DrawId123456789_xyz')

  const nonGoogle = 'https://example.com/file.pdf'
  assert.equal(extractGoogleDriveFileId(nonGoogle), null)
})

test('detectTemplateType identifies Google Docs, Slides, Sheets, Drawings, and PDFs', () => {
  assert.equal(detectTemplateType('https://docs.google.com/presentation/d/abc123/edit'), 'google_slides')
  assert.equal(detectTemplateType('https://docs.google.com/document/d/abc123/edit'), 'google_docs')
  assert.equal(detectTemplateType('https://docs.google.com/spreadsheets/d/abc123/edit'), 'google_sheets')
  assert.equal(detectTemplateType('https://docs.google.com/drawings/d/abc123/edit'), 'google_drawings')
  assert.equal(detectTemplateType('https://example.com/worksheet.pdf'), 'pdf')
  assert.equal(detectTemplateType('https://example.com/image.png'), 'image')
  assert.equal(detectTemplateType('https://example.com/article'), 'generic')
})

test('getMaterialPdfUrl returns expected direct PDF or converter route', () => {
  const slidesUrl = 'https://docs.google.com/presentation/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit'
  const expectedSlidesProxy = `/api/materials/convert-to-pdf?url=${encodeURIComponent(slidesUrl)}`
  assert.equal(getMaterialPdfUrl(slidesUrl), expectedSlidesProxy)

  const docsUrl = 'https://docs.google.com/document/d/195j9eDD3ccHL23q20I1YEvv4iZrYxTspS2jE5P_v40U/edit'
  const expectedDocsProxy = `/api/materials/convert-to-pdf?url=${encodeURIComponent(docsUrl)}`
  assert.equal(getMaterialPdfUrl(docsUrl), expectedDocsProxy)

  const sheetsUrl = 'https://docs.google.com/spreadsheets/d/1qpyC0XzvGhL2TspS2jE5P_v40Uq20I1YEvv4iZrYxTs/edit'
  const expectedSheetsProxy = `/api/materials/convert-to-pdf?url=${encodeURIComponent(sheetsUrl)}`
  assert.equal(getMaterialPdfUrl(sheetsUrl), expectedSheetsProxy)

  const drawingsUrl = 'https://docs.google.com/drawings/d/1DrawId123456789_xyz/edit'
  const expectedDrawingsProxy = `/api/materials/convert-to-pdf?url=${encodeURIComponent(drawingsUrl)}`
  assert.equal(getMaterialPdfUrl(drawingsUrl), expectedDrawingsProxy)

  const directPdf = 'https://example.com/handout.pdf'
  assert.equal(getMaterialPdfUrl(directPdf), directPdf)

  const website = 'https://example.com/resource'
  assert.equal(getMaterialPdfUrl(website), null)
})

test('isConvertibleToSlate validates conversion compatibility', () => {
  assert.equal(isConvertibleToSlate('https://docs.google.com/presentation/d/abc/edit'), true)
  assert.equal(isConvertibleToSlate('https://docs.google.com/document/d/abc/edit'), true)
  assert.equal(isConvertibleToSlate('https://docs.google.com/spreadsheets/d/abc/edit'), true)
  assert.equal(isConvertibleToSlate('https://docs.google.com/drawings/d/abc/edit'), true)
  assert.equal(isConvertibleToSlate('https://example.com/test.pdf'), true)
  assert.equal(isConvertibleToSlate('https://example.com/test.png'), false)
  assert.equal(isConvertibleToSlate('https://wikipedia.org'), false)
})

test('expandPdfSlides logic replicates multi-page slide expansion for converted Google attachments', () => {
  function getPdfPage(backgroundUrl) {
    const match = backgroundUrl?.match(/^(.*)#doodlepad-pdf-page=([1-9]\d*)$/)
    return match ? { sourceUrl: match[1], pageNumber: Number(match[2]) } : null
  }

  function pdfSourceUrl(url) {
    return url.split('#', 1)[0]
  }

  function expandPdfSlides(slate, sourceUrl, pageCount) {
    const slides = []
    let activeSlideIndex = 0
    let expanded = false
    for (const [index, slide] of slate.slides.entries()) {
      if (index === slate.activeSlideIndex) activeSlideIndex = slides.length
      if (!slide.backgroundUrl || getPdfPage(slide.backgroundUrl) || pdfSourceUrl(slide.backgroundUrl) !== sourceUrl) {
        slides.push(slide)
        continue
      }
      expanded = true
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
        const backgroundUrl = `${sourceUrl}#doodlepad-pdf-page=${pageNumber}`
        slides.push(pageNumber === 1
          ? { ...slide, backgroundUrl }
          : { id: `${slide.id}-page-${pageNumber}`, backgroundUrl, history: { past: [], present: [], future: [] } })
      }
    }
    return expanded ? { slides, activeSlideIndex } : slate
  }

  const convertedUrl = '/api/materials/convert-to-pdf?url=https%3A%2F%2Fdocs.google.com%2Fpresentation%2Fd%2F123'
  const initialSlate = {
    slides: [
      { id: 'material-0', backgroundUrl: convertedUrl, history: { past: [], present: [], future: [] } },
    ],
    activeSlideIndex: 0,
  }

  const expandedSlate = expandPdfSlides(initialSlate, convertedUrl, 4)
  assert.equal(expandedSlate.slides.length, 4)
  assert.equal(expandedSlate.slides[0].backgroundUrl, `${convertedUrl}#doodlepad-pdf-page=1`)
  assert.equal(expandedSlate.slides[1].backgroundUrl, `${convertedUrl}#doodlepad-pdf-page=2`)
  assert.equal(expandedSlate.slides[2].backgroundUrl, `${convertedUrl}#doodlepad-pdf-page=3`)
  assert.equal(expandedSlate.slides[3].backgroundUrl, `${convertedUrl}#doodlepad-pdf-page=4`)
})
