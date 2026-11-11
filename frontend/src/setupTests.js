import '@testing-library/jest-dom'
import { configure } from '@testing-library/react'

// The CI runner is slow, and findBy/waitFor give up after 1 second by default
configure({ asyncUtilTimeout: 10000 })

// jsdom does not measure layout. ProseMirror (the rich-text editor) asks for text rectangles when
// it scrolls the cursor into view, so give it empty ones.
const emptyRects = () => Object.assign([], { item: () => null })
const emptyRect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 })
Range.prototype.getClientRects ??= emptyRects
Range.prototype.getBoundingClientRect ??= emptyRect
Text.prototype.getClientRects ??= emptyRects
document.elementFromPoint ??= () => null
