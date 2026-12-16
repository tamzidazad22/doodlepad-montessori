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

/**
 * Extracts normalized multi-slide metadata from student board docs or assignment templates.
 */
export function extractSlateSlideInfo(
  rawBoardDoc: unknown,
  templateMaterials?: Array<{ id?: string; url?: string; preview_url?: string }>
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

    return {
      slides,
      activeSlideIndex,
      currentPage: activeSlideIndex + 1,
      pageCount: slides.length,
      hasMultiplePages: slides.length > 1,
      workedSlideCount,
      totalStrokes,
    }
  }

  // 3. If no slides array in boardDoc, check if assignment has multiple template_materials
  if (Array.isArray(templateMaterials) && templateMaterials.length > 1) {
    const rootObjects = Array.isArray(boardDoc?.objects) ? boardDoc.objects : []
    const rootBackground = typeof boardDoc?.backgroundUrl === 'string' ? boardDoc.backgroundUrl : undefined

    let matchedIndex = 0
    if (rootBackground) {
      const foundIdx = templateMaterials.findIndex((m) => (m.url || m.preview_url) === rootBackground)
      if (foundIdx !== -1) matchedIndex = foundIdx
    }

    const slides: SlateSlideItem[] = templateMaterials.map((material, idx) => ({
      id: material.id || `material-${idx}`,
      backgroundUrl: material.url || material.preview_url || undefined,
      objects: idx === matchedIndex ? rootObjects : [],
    }))

    const workedSlideCount = rootObjects.length > 0 ? 1 : 0
    const totalStrokes = rootObjects.length

    return {
      slides,
      activeSlideIndex: matchedIndex,
      currentPage: matchedIndex + 1,
      pageCount: slides.length,
      hasMultiplePages: true,
      workedSlideCount,
      totalStrokes,
    }
  }

  // 4. Fallback: single-page slate
  const rootObjects = Array.isArray(boardDoc?.objects) ? boardDoc.objects : []
  const singleSlide: SlateSlideItem = {
    id: 'single-page',
    backgroundUrl: typeof boardDoc?.backgroundUrl === 'string' ? boardDoc.backgroundUrl : undefined,
    objects: rootObjects,
    template: boardDoc?.template,
    templatePrompts: boardDoc?.templatePrompts,
  }

  return {
    slides: [singleSlide],
    activeSlideIndex: 0,
    currentPage: 1,
    pageCount: 1,
    hasMultiplePages: false,
    workedSlideCount: rootObjects.length > 0 ? 1 : 0,
    totalStrokes: rootObjects.length,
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
  if (statusKey === 'active') {
    return `Active on Page ${slideInfo.currentPage}`
  }
  if (slideInfo.hasMultiplePages) {
    return `Page ${slideInfo.currentPage} of ${slideInfo.pageCount}`
  }
  return 'Page 1 of 1'
}
