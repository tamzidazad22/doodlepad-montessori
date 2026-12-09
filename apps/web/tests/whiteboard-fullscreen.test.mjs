import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const readSource = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8')

test('WhiteboardToolbar props include isFullscreen, onToggleFullscreen, onOpenNewWindow', () => {
  const toolbarSource = readSource('src/components/whiteboard/WhiteboardToolbar.tsx')

  assert.ok(
    toolbarSource.includes('isFullscreen?: boolean'),
    'ToolbarProps must include isFullscreen?: boolean',
  )
  assert.ok(
    toolbarSource.includes('onToggleFullscreen?: () => void'),
    'ToolbarProps must include onToggleFullscreen?: () => void',
  )
  assert.ok(
    toolbarSource.includes('onOpenNewWindow?: () => void'),
    'ToolbarProps must include onOpenNewWindow?: () => void',
  )
})

test('WhiteboardToolbar disambiguates zoom reset from full screen', () => {
  const toolbarSource = readSource('src/components/whiteboard/WhiteboardToolbar.tsx')

  // Zoom reset is attached to percentage display, not Maximize2
  assert.ok(
    toolbarSource.includes('aria-label="Reset zoom to 100%"'),
    'Zoom reset percentage button must have aria-label="Reset zoom to 100%"',
  )
  assert.ok(
    toolbarSource.includes('title="Reset zoom to 100%"'),
    'Zoom reset percentage button must have title="Reset zoom to 100%"',
  )
  assert.ok(
    toolbarSource.includes('p.setZoom(1)'),
    'Zoom reset button must call p.setZoom(1)',
  )
})

test('WhiteboardToolbar renders full screen toggle with dynamic icons, titles, and active styles', () => {
  const toolbarSource = readSource('src/components/whiteboard/WhiteboardToolbar.tsx')

  // Maximize2 and Minimize2 imports
  assert.ok(toolbarSource.includes('Maximize2'), 'Must import Maximize2 from lucide-react')
  assert.ok(toolbarSource.includes('Minimize2'), 'Must import Minimize2 from lucide-react')

  // Button title & aria-label switching
  assert.ok(
    toolbarSource.includes("aria-label={p.isFullscreen ? 'Exit full screen' : 'Full screen'}"),
    'Must toggle aria-label between Exit full screen and Full screen',
  )
  assert.ok(
    toolbarSource.includes("title={p.isFullscreen ? 'Exit full screen' : 'Full screen'}"),
    'Must toggle title between Exit full screen and Full screen',
  )

  // Icon switching
  assert.ok(
    toolbarSource.includes(
      'p.isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />',
    ),
    'Must render Minimize2 when fullscreen and Maximize2 when not fullscreen',
  )

  // Active styling when fullscreen
  assert.ok(
    toolbarSource.includes('p.isFullscreen ? active : idle'),
    'Must apply active styling when isFullscreen is true',
  )
})

test('WhiteboardToolbar renders open in new window button', () => {
  const toolbarSource = readSource('src/components/whiteboard/WhiteboardToolbar.tsx')

  assert.ok(toolbarSource.includes('ExternalLink'), 'Must import ExternalLink from lucide-react')
  assert.ok(
    toolbarSource.includes('aria-label="Open in new window"'),
    'Must have aria-label="Open in new window"',
  )
  assert.ok(
    toolbarSource.includes('title="Open in new window"'),
    'Must have title="Open in new window"',
  )
  assert.ok(
    toolbarSource.includes('onClick={p.onOpenNewWindow}'),
    'Must trigger onOpenNewWindow callback on click',
  )
})

test('WhiteboardClient implements canvasWrapperRef and HTML5 Fullscreen API with document fullscreenchange synchronization', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Ref definition
  assert.ok(
    clientSource.includes('canvasWrapperRef = useRef<HTMLDivElement>(null)'),
    'Must create canvasWrapperRef for the whiteboard container',
  )

  // Fullscreen API invocation
  assert.ok(
    clientSource.includes('requestFullscreen()'),
    'Must call requestFullscreen on container',
  )
  assert.ok(
    clientSource.includes('exitFullscreen()'),
    'Must call exitFullscreen on document',
  )

  // fullscreenchange synchronization
  assert.ok(
    clientSource.includes("addEventListener('fullscreenchange'"),
    'Must attach fullscreenchange event listener to synchronize state',
  )
  assert.ok(
    clientSource.includes("removeEventListener('fullscreenchange'"),
    'Must clean up fullscreenchange event listener on unmount',
  )
})

test('WhiteboardClient provides CSS fallback state and Escape key listener when requestFullscreen is rejected', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // CSS fullscreen fallback state
  assert.ok(
    clientSource.includes('isCssFullscreen'),
    'Must track isCssFullscreen state for fallback',
  )
  assert.ok(
    clientSource.includes('fixed inset-0 z-[100] flex flex-col'),
    'Must apply fixed inset-0 z-[100] flex flex-col for fullscreen presentation',
  )

  // Keyboard Escape listener for CSS fallback
  assert.ok(
    clientSource.includes("e.key === 'Escape'"),
    'Must listen for Escape key to exit CSS fullscreen fallback',
  )
})

test('WhiteboardClient and BoardCanvas expand cleanly to fill the screen in fullscreen mode', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')
  const canvasSource = readSource('src/components/whiteboard/WhiteboardCanvas.tsx')

  // Canvas prop supports className expansion
  assert.ok(
    canvasSource.includes('className?: string'),
    'BoardCanvasProps must accept optional className',
  )
  assert.ok(
    canvasSource.includes('className ?? \'max-h-[70vh]\''),
    'BoardCanvas must fallback to max-h-[70vh] when not overridden',
  )

  // Fullscreen mode overrides max-h constraint with flex-1 min-h-0
  assert.ok(
    clientSource.includes("className={isFullscreen ? 'flex-1 min-h-0' : undefined}"),
    'Must pass flex-1 min-h-0 to BoardCanvas when in fullscreen',
  )
})

test('WhiteboardClient implements handleOpenNewWindow preserving class and session query params', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Implementation logic
  assert.ok(
    clientSource.includes('handleOpenNewWindow'),
    'Must define handleOpenNewWindow callback',
  )
  assert.ok(
    clientSource.includes("window.open(currentUrl.toString(), '_blank', 'noopener,noreferrer')"),
    'Must open in new window with _blank and noopener,noreferrer',
  )
  assert.ok(
    clientSource.includes("searchParams.set('class'"),
    'Must preserve class ID param in URL',
  )
  assert.ok(
    clientSource.includes("searchParams.set('session'"),
    'Must preserve session ID param in URL',
  )

  // Top action bar button presence
  assert.ok(
    clientSource.includes('title="Open in new window"'),
    'Top action bar must feature Open in new window button',
  )
  assert.ok(
    clientSource.includes('New window'),
    'Top action bar button must display New window label',
  )
})

test('Simulated functional behavior: fullscreen and new window logic', async () => {
  // Test simulated window resolution
  const buildUrl = (originPath, classId, sessionId) => {
    const url = new URL(originPath, 'https://microschool.local')
    if (classId) url.searchParams.set('class', classId)
    if (sessionId) url.searchParams.set('session', sessionId)
    return url.toString()
  }

  assert.equal(
    buildUrl('/whiteboard', 'c-1', 's-2'),
    'https://microschool.local/whiteboard?class=c-1&session=s-2',
  )
  assert.equal(
    buildUrl('/whiteboard?themeQuestion=What+is+art', 'c-1', 's-2'),
    'https://microschool.local/whiteboard?themeQuestion=What+is+art&class=c-1&session=s-2',
  )

  // Test simulated fullscreen toggle logic with rejection fallback
  let isFullscreen = false
  let isCssFullscreen = false

  const mockContainer = {
    requestFullscreen: async () => {
      // Simulate API rejection / block in restricted environment
      throw new Error('Permissions policy violation')
    },
  }

  const toggle = async (container) => {
    if (isFullscreen) {
      isFullscreen = false
      isCssFullscreen = false
    } else {
      if (container && typeof container.requestFullscreen === 'function') {
        try {
          await container.requestFullscreen()
          isFullscreen = true
          isCssFullscreen = false
        } catch {
          isFullscreen = true
          isCssFullscreen = true
        }
      } else {
        isFullscreen = true
        isCssFullscreen = true
      }
    }
  }

  await toggle(mockContainer)
  assert.equal(isFullscreen, true, 'Should enter fullscreen on toggle')
  assert.equal(isCssFullscreen, true, 'Should activate CSS fallback when requestFullscreen throws')

  // Simulate Escape key
  const handleKeyDown = (e) => {
    if (e.key === 'Escape' && isCssFullscreen) {
      isFullscreen = false
      isCssFullscreen = false
    }
  }

  handleKeyDown({ key: 'Escape' })
  assert.equal(isFullscreen, false, 'Escape key should exit fullscreen')
  assert.equal(isCssFullscreen, false, 'CSS fallback should deactivate')
})

test('Focus / Annotate renders a full-screen view container without dimmed modal overlay', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  // Fullscreen container without modal dimming overlay
  assert.ok(
    !clientSource.includes('bg-slate-900/50'),
    'Must not use bg-slate-900/50 dimmed modal overlay',
  )
  assert.ok(
    !clientSource.includes('w-full max-w-5xl'),
    'Must not constrain annotate view to w-full max-w-5xl dialog',
  )
  assert.ok(
    clientSource.includes('className="fixed inset-0 z-50 flex flex-col bg-[var(--bg,#f8fafc)] p-4 space-y-3 overflow-hidden"'),
    'Focus / Annotate container must use fixed inset-0 full-screen view styling',
  )
  assert.ok(
    clientSource.includes('role="region"'),
    'Focus / Annotate must use role="region"',
  )
})

test('Focus / Annotate renders Back to Student Grid with ArrowLeft, Done button, and Feedback Layer Active banner', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(clientSource.includes('ArrowLeft'), 'Must import and use ArrowLeft icon')
  assert.ok(
    clientSource.includes('Back to Student Grid'),
    'Must render Back to Student Grid button label',
  )
  assert.ok(
    clientSource.includes('aria-label="Back to grid"'),
    'Back button must have aria-label="Back to grid"',
  )
  assert.ok(
    clientSource.includes('Feedback Layer Active'),
    'Must render Feedback Layer Active indicator',
  )
  assert.ok(
    clientSource.includes('Done'),
    'Must render Done button',
  )
  // Escape key handler when focusId is active
  assert.ok(
    clientSource.includes('if (!focusId) return') && clientSource.includes("if (e.key === 'Escape')"),
    'Must handle Escape key to exit focus mode',
  )
})

test('Focus / Annotate BoardCanvas expands cleanly with flex-1 min-h-0', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes('className="flex-1 min-h-0"'),
    'BoardCanvas in focus / annotate mode must expand with flex-1 min-h-0',
  )
})

test('WhiteboardClient handleOpenNewWindow appends fullscreen=true', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes("currentUrl.searchParams.set('fullscreen', 'true')"),
    'handleOpenNewWindow must append fullscreen=true query parameter',
  )

  // Functional test for URL generation
  const buildNewWindowUrl = (originPath, classId, sessionId) => {
    const url = new URL(originPath, 'https://microschool.local')
    if (classId) url.searchParams.set('class', classId)
    if (sessionId) url.searchParams.set('session', sessionId)
    url.searchParams.set('fullscreen', 'true')
    return url.toString()
  }

  assert.equal(
    buildNewWindowUrl('/whiteboard', 'c-1', 's-2'),
    'https://microschool.local/whiteboard?class=c-1&session=s-2&fullscreen=true',
  )
})

test('WhiteboardClient isFullscreen initializes from fullscreen=true or mode=standalone', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes("params.get('fullscreen') === 'true' || params.get('mode') === 'standalone'"),
    'isFullscreen and isCssFullscreen must initialize by checking fullscreen=true or mode=standalone',
  )

  // Functional test for URL query param initializer logic
  const checkInitialFullscreen = (searchString) => {
    const params = new URLSearchParams(searchString)
    return params.get('fullscreen') === 'true' || params.get('mode') === 'standalone'
  }

  assert.equal(checkInitialFullscreen('?fullscreen=true'), true, 'Should be true when fullscreen=true')
  assert.equal(checkInitialFullscreen('?class=c1&fullscreen=true'), true, 'Should be true with class and fullscreen=true')
  assert.equal(checkInitialFullscreen('?mode=standalone'), true, 'Should be true when mode=standalone')
  assert.equal(checkInitialFullscreen('?fullscreen=false'), false, 'Should be false when fullscreen=false')
  assert.equal(checkInitialFullscreen(''), false, 'Should be false when search params empty')
})

test('WhiteboardClient applies z-[100] full screen canvas overlay for teacher and student', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes("fixed inset-0 z-[100] flex flex-col bg-[var(--bg,#f8fafc)] p-3 sm:p-4 space-y-2 overflow-hidden"),
    'Must apply z-[100] container overlay to sit reliably above dashboard sidebar (z-50)',
  )
})

test('WhiteboardClient cleans up fullscreen query param on exit via window.history.replaceState', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes("url.searchParams.delete('fullscreen')"),
    'Must delete fullscreen parameter from searchParams on exit',
  )
  assert.ok(
    clientSource.includes("window.history.replaceState(null, '', `${url.pathname}${url.search ? url.search : ''}`)"),
    'Must replace URL state without triggering page reload',
  )
})

test('WhiteboardClient renders clean compact header bar in full screen mode with exit button', () => {
  const clientSource = readSource('src/app/(dashboard)/whiteboard/WhiteboardClient.tsx')

  assert.ok(
    clientSource.includes('Full Screen Canvas'),
    'Must render Full Screen Canvas badge in fullscreen mode',
  )
  assert.ok(
    clientSource.includes('Exit full screen'),
    'Must render Exit full screen button in fullscreen header',
  )
  assert.ok(
    clientSource.includes('Minimize2'),
    'Must use Minimize2 icon for Exit full screen action',
  )
})


