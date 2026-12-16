/**
 * Helpers for extracting and navigating multi-slide / multi-page student interactive slates.
 * Handles _board_doc structures produced by StudentAssignmentSlate, WhiteboardCanvas,
 * and template materials.
 */

export interface SlateSlideItem {
  id?: string
  backgroundUrl?: string
  objects: any[]
  template?: string
  templatePrompts?: any
  [key: string]: any
}

export interface SlateSlideInfo {
  slides: SlateSlideItem[]
  activeSlideIndex: number // 0-based
  currentPage: number // 1-based (activeSlideIndex + 1)
  pageCount: number
  hasMultiplePages: boolean
  workedSlideCount: number
  totalStrokes: number
  activeAttachmentId?: string
  activeAttachmentTitle?: string
  activeAttachmentPage: number
  activeAttachmentPageCount: number
}

function safeParseJson(input: unknown): any {
  if (typeof input === 'string') {
    try {
      return JSON.parse(input)
    } catch {
      return undefined
    }
  }
  return input
}

function resolveAttachmentInfo(
  boardDoc: any,
  slides: SlateSlideItem[],
  activeSlideIndex: number,
  templateMaterials?: Array<{ id?: string; title?: string; url?: string; preview_url?: string }>
): { activeAttachmentId?: string; activeAttachmentTitle?: string; activeAttachmentPage: number; activeAttachmentPageCount: number } {
  if (boardDoc?.activeAttachmentId || boardDoc?.activeAttachmentTitle) {
    return {
      activeAttachmentId: boardDoc.activeAttachmentId,
      activeAttachmentTitle: boardDoc.activeAttachmentTitle,
      activeAttachmentPage: typeof boardDoc.activeAttachmentPage === 'number' ? boardDoc.activeAttachmentPage : 1,
      activeAttachmentPageCount: typeof boardDoc.activeAttachmentPageCount === 'number' ? boardDoc.activeAttachmentPageCount : 1,
    }
  }

  if (!templateMaterials?.length || !slides.length) {
    return { activeAttachmentPage: 1, activeAttachmentPageCount: slides.length || 1 }
  }

  const activeSlide = slides[activeSlideIndex]
  const bgUrl = activeSlide?.backgroundUrl
  if (!bgUrl) {
    return { activeAttachmentTitle: 'Blank canvas', activeAttachmentPage: 1, activeAttachmentPageCount: 1 }
  }

  const baseBgUrl = bgUrl.split('#doodlepad-pdf-page=')[0]

  const matchedMaterial = templateMaterials.find((m) => {
    const materialUrl = m.url || m.preview_url || ''
    const baseMaterialUrl = materialUrl.split('#')[0]
    return materialUrl === bgUrl || baseMaterialUrl === baseBgUrl
  })

  if (!matchedMaterial) {
    return { activeAttachmentPage: 1, activeAttachmentPageCount: slides.length || 1 }
  }

  const matchedBaseUrl = (matchedMaterial.url || matchedMaterial.preview_url || '').split('#')[0]
  let attachmentPageCount = 0
  let attachmentPage = 1
  for (let i = 0; i < slides.length; i++) {
    const slideBg = slides[i].backgroundUrl
    if (!slideBg) continue
    const slideBaseUrl = slideBg.split('#doodlepad-pdf-page=')[0]
    if (slideBaseUrl === matchedBaseUrl) {
      attachmentPageCount++
      if (i === activeSlideIndex) {
        attachmentPage = attachmentPageCount
      }
    }
  }

  if (attachmentPageCount === 0) attachmentPageCount = 1

  return {
    activeAttachmentId: matchedMaterial.id,
    activeAttachmentTitle: matchedMaterial.title,
    activeAttachmentPage: attachmentPage,
    activeAttachmentPageCount: attachmentPageCount,
  }
}

/**
 * Extracts normalized multi-slide metadata from student board docs or assignment templates.
 */
export function extractSlateSlideInfo(
  rawBoardDoc: unknown,
  templateMaterials?: Array<{ id?: string; title?: string; url?: string; preview_url?: string }>
): SlateSlideInfo {
  const boardDoc = safeParseJson(rawBoardDoc)

  // 1. Check for explicit slides array
  const rawSlides = boardDoc && typeof boardDoc === 'object' && Array.isArray((boardDoc as any).slides)
    ? (boardDoc as any).slides
    : null

  // 2. Check for alternative pages array
  const rawPages = boardDoc && typeof boardDoc === 'object' && Array.isArray((boardDoc as any).pages)
    ? (boardDoc as any).pages
    : null

  const candidateArray = (rawSlides && rawSlides.length > 0)
    ? rawSlides
    : (rawPages && rawPages.length > 0)
    ? rawPages
    : null

  if (candidateArray && candidateArray.length > 0) {
    const slides: SlateSlideItem[] = candidateArray.map((item: any, idx: number) => {
      const parsedItem = safeParseJson(item) || {}
      return {
        id: parsedItem.id || `slide-${idx}`,
        backgroundUrl: parsedItem.backgroundUrl || undefined,
        objects: Array.isArray(parsedItem.objects) ? parsedItem.objects : [],
        template: parsedItem.template,
        templatePrompts: parsedItem.templatePrompts,
      }
    })

    const rawActiveIndex =
      typeof boardDoc?.activeSlideIndex === 'number'
        ? boardDoc.activeSlideIndex
        : typeof boardDoc?.activePageIndex === 'number'
        ? boardDoc.activePageIndex
        : typeof boardDoc?.currentSlideIndex === 'number'
        ? boardDoc.currentSlideIndex
        : 0

    const activeSlideIndex = Number.isInteger(rawActiveIndex)
      ? Math.max(0, Math.min(slides.length - 1, rawActiveIndex))
      : 0

    const workedSlideCount = slides.filter((s) => s.objects.length > 0).length
    const totalStrokes = slides.reduce((acc, s) => acc + s.objects.length, 0)
    const attachmentInfo = resolveAttachmentInfo(boardDoc, slides, activeSlideIndex, templateMaterials)

    return {
      slides,
      activeSlideIndex,
      currentPage: activeSlideIndex + 1,
      pageCount: slides.length,
      hasMultiplePages: slides.length > 1,
      workedSlideCount,
      totalStrokes,
      ...attachmentInfo,
    }
  }

  // 3. Fallback: single-page slate
  const rootObjects = Array.isArray(boardDoc?.objects) ? boardDoc.objects : []
  const singleSlide: SlateSlideItem = {
    id: 'single-page',
    backgroundUrl: typeof boardDoc?.backgroundUrl === 'string' ? boardDoc.backgroundUrl : undefined,
    objects: rootObjects,
    template: boardDoc?.template,
    templatePrompts: boardDoc?.templatePrompts,
  }

  const attachmentInfo = resolveAttachmentInfo(boardDoc, [singleSlide], 0, templateMaterials)

  return {
    slides: [singleSlide],
    activeSlideIndex: 0,
    currentPage: 1,
    pageCount: 1,
    hasMultiplePages: false,
    workedSlideCount: rootObjects.length > 0 ? 1 : 0,
    totalStrokes: rootObjects.length,
    ...attachmentInfo,
  }
}

/**
 * Reconstructs a board doc focused on a single selected slide.
 */
export function getSlideBoardDoc(
  rawBoardDoc: unknown,
  slideIndex: number,
  slides?: SlateSlideItem[]
): any {
  const boardDoc = safeParseJson(rawBoardDoc) || {}
  const resolvedSlides = slides || (Array.isArray(boardDoc.slides) ? boardDoc.slides : Array.isArray(boardDoc.pages) ? boardDoc.pages : [])

  if (resolvedSlides && resolvedSlides.length > 0) {
    const safeIdx = Math.max(0, Math.min(slideIndex, resolvedSlides.length - 1))
    const target = resolvedSlides[safeIdx] || {}
    return {
      ...boardDoc,
      template: target.template || boardDoc.template || 'blank',
      templatePrompts: target.templatePrompts || boardDoc.templatePrompts,
      backgroundUrl: target.backgroundUrl,
      objects: Array.isArray(target.objects) ? target.objects : [],
      activeSlideIndex: safeIdx,
      slides: resolvedSlides,
    }
  }

  return {
    ...boardDoc,
    template: boardDoc.template || 'blank',
    templatePrompts: boardDoc.templatePrompts,
    backgroundUrl: boardDoc.backgroundUrl,
    objects: Array.isArray(boardDoc.objects) ? boardDoc.objects : [],
    activeSlideIndex: 0,
  }
}

/**
 * Generates badge label according to student activity status and page count.
 */
export function formatSlidePageBadge(slideInfo: SlateSlideInfo, statusKey?: string): string {
  const title = slideInfo.activeAttachmentTitle
  const page = slideInfo.activeAttachmentPage
  const count = slideInfo.activeAttachmentPageCount
  const pageNotation = `(${page}/${count})`

  if (title) {
    return `${title} ${pageNotation}`
  }
  if (statusKey === 'active') {
    return `Active on Page ${slideInfo.currentPage}`
  }
  if (slideInfo.hasMultiplePages) {
    return `Page ${slideInfo.currentPage} of ${slideInfo.pageCount}`
  }
  return 'Page 1 of 1'
}
