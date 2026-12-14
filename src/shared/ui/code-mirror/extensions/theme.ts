import { EditorView } from '@codemirror/view'
import { SyntaxClass } from './highlight'

const onSurface = (opacity: number) => `rgba(var(--v-theme-on-surface), ${opacity})`
const color = (name: string) => `rgb(var(--v-theme-${name}))`
const underline = (name: string) => ({
  backgroundImage: 'none',
  textDecoration: `underline wavy ${color(name)}`,
  textUnderlineOffset: '3px',
})

/** Colours come from the app's theme, so the editor follows light and dark mode by itself. */
export const editorTheme = EditorView.theme({
  '&': { minWidth: '0', color: 'inherit', backgroundColor: 'transparent' },
  // The same focus mark as the other fields.
  '&.cm-focused': { outline: 'none', boxShadow: `inset 0 -2px 0 ${color('primary')}` },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: 'var(--code-line)', fontVariantLigatures: 'none' },
  '.cm-content': { padding: 'var(--code-padding) 0', caretColor: color('on-surface') },
  '.cm-content:focus-visible': { outline: 'none' },
  '.cm-line': { padding: '0 12px' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: onSurface(0.09) },
  '.cm-gutters': {
    border: 'none',
    borderRight: `1px solid ${onSurface(0.12)}`,
    backgroundColor: 'transparent',
    color: onSurface(0.4),
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '36px', padding: '0 8px', cursor: 'pointer' },
  '.cm-gutterElement.cm-activeLineGutter': { color: color('on-surface') },
  '&.cm-focused .cm-matchingBracket': { backgroundColor: onSurface(0.16) },

  [`.${SyntaxClass.Keyword}`]: { color: color('warning') },
  [`.${SyntaxClass.Literal}`]: { color: color('success') },
  [`.${SyntaxClass.Vue}`]: { color: color('primary'), fontWeight: '700' },
  [`.${SyntaxClass.Comment}`]: { color: onSurface(0.5), fontStyle: 'italic' },
  '.cm-lintRange-warning': underline('warning'),
  '.cm-lintRange-error': underline('error'),

  '.cm-tooltip': {
    maxWidth: 'min(420px, 90vw)',
    border: `1px solid ${onSurface(0.25)}`,
    borderRadius: '6px',
    backgroundColor: color('surface'),
    color: color('on-surface'),
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.35)',
    fontSize: '12px',
  },
  '.cm-tooltip .cm-type-help': { padding: '4px 8px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' },
  '.cm-tooltip .cm-type-help p': { opacity: '0.7' },
  '.cm-tooltip.cm-completionInfo': { padding: '0', maxHeight: '200px', overflowY: 'auto' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { maxHeight: '180px', fontFamily: 'inherit' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '2px 8px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
    backgroundColor: 'rgba(var(--v-theme-primary), 0.28)',
    color: 'inherit',
  },
})
