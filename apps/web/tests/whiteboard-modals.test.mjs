import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

const root = join(import.meta.dirname, '..')
const whiteboardClient = readFileSync(join(root, 'src/app/(dashboard)/whiteboard/WhiteboardClient.tsx'), 'utf8')
const sharedBoardPanel = readFileSync(join(root, 'src/components/whiteboard/SharedBoardPanel.tsx'), 'utf8')

describe('whiteboard-modals', () => {
  it('WhiteboardClient has no window.prompt', () => {
    assert.ok(!whiteboardClient.includes('window.prompt'), 'Found window.prompt in WhiteboardClient.tsx')
  })

  it('WhiteboardClient has no window.confirm', () => {
    assert.ok(!whiteboardClient.includes('window.confirm'), 'Found window.confirm in WhiteboardClient.tsx')
  })

  it('SharedBoardPanel has no window.confirm', () => {
    assert.ok(!sharedBoardPanel.includes('window.confirm'), 'Found window.confirm in SharedBoardPanel.tsx')
  })

  it('ThemePromptModal is defined in WhiteboardClient', () => {
    assert.ok(whiteboardClient.includes('ThemePromptModal'), 'ThemePromptModal not found in WhiteboardClient.tsx')
  })

  it('ThemePromptModal has a textarea input', () => {
    assert.ok(whiteboardClient.includes('ThemePromptModal') && whiteboardClient.includes('<textarea'), 'ThemePromptModal textarea not found')
  })

  it('ThemePromptModal has submit and cancel buttons', () => {
    assert.ok(whiteboardClient.includes('Add to Board'), 'ThemePromptModal submit button not found')
    assert.ok(whiteboardClient.includes('Cancel'), 'Cancel button not found')
  })

  it('DeleteBoardModal is defined in WhiteboardClient', () => {
    assert.ok(whiteboardClient.includes('DeleteBoardModal'), 'DeleteBoardModal not found in WhiteboardClient.tsx')
  })

  it('DeleteBoardModal has destructive confirm button', () => {
    assert.ok(whiteboardClient.includes('Delete Board'), 'DeleteBoardModal confirm button not found')
  })

  it('ClearSharedBoardModal is defined in SharedBoardPanel', () => {
    assert.ok(sharedBoardPanel.includes('ClearSharedBoardModal'), 'ClearSharedBoardModal not found in SharedBoardPanel.tsx')
  })

  it('ClearSharedBoardModal has destructive confirm button', () => {
    assert.ok(sharedBoardPanel.includes('Clear for Everyone'), 'ClearSharedBoardModal confirm button not found')
  })
})
