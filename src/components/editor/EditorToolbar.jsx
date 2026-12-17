import React, { useState, useEffect, useRef } from 'react'
import {
  MousePointer2, Type, Image, Pencil, Square, PenLine,
  Highlighter, EyeOff, Undo2, Redo2, ZoomIn, ZoomOut,
  Download, Scan, Loader2, Bold, Italic, Underline,
  PanelLeft, SlidersHorizontal, X, Search
} from 'lucide-react'
import toast from 'react-hot-toast'
import { usePdfStore } from '../../store/pdfStore.js'
import { exportPdf, downloadBytes } from '../../lib/pdfExporter.js'
import { renderPage, extractTextItems, getPageBaseSize } from '../../lib/pdfRenderer.js'
import { ocrCanvas } from '../../lib/ocrEngine.js'
import DropZone from '../ui/DropZone.jsx'
import ShortcutsHelp from './ShortcutsHelp.jsx'
import styles from './EditorToolbar.module.css'

const TOOLS = [
  { id: 'select',    icon: MousePointer2, label: 'Select & edit' },
  { id: 'text',      icon: Type,          label: 'Add text box' },
  { id: 'image',     icon: Image,         label: 'Add image' },
  { id: 'draw',      icon: Pencil,        label: 'Draw freehand' },
  { id: 'shape',     icon: Square,        label: 'Rectangle shape' },
  { id: 'sign',      icon: PenLine,       label: 'Add signature' },
  { id: 'highlight', icon: Highlighter,   label: 'Highlight' },
  { id: 'redact',    icon: EyeOff,        label: 'Redact' },
]

const TOOL_HINTS = {
  text: 'Tap anywhere on the PDF page to add a new text box',
  draw: 'Draw freely on the PDF with your mouse or finger',
  shape: 'Click and drag on the PDF to draw a rectangle',
  highlight: 'Drag across text to highlight it in yellow',
  redact: 'Drag over sensitive text to black it out permanently',
}

const FONTS = [
  'Arial', 'Helvetica', 'Times New Roman', 'Georgia',
  'Courier New', 'Verdana', 'Tahoma', 'Trebuchet MS',
  'Calibri', 'Cambria', 'Garamond', 'Palatino',
]

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export default function EditorToolbar() {
  const {
    activeTool, setActiveTool, zoom, setZoom,
    file, editLayers, pageCount, fileName, pageBgs, blockBgs,
    currentPage, addTextBlock, addAnnotation, reset, setSignModalOpen,
    selectedElement, selectedElementPage,
    updateTextBlock, commitExtractedEdit,
    undoEdit, redoEdit,
    mobilePagesOpen, mobilePropertiesOpen,
    setMobilePagesOpen, setMobilePropertiesOpen,
  } = usePdfStore()

  const imgInputRef = useRef(null)
  const [ocrRunning, setOcrRunning] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(0)

  const [replaceOpen, setReplaceOpen] = useState(false)
  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [replacing, setReplacing] = useState(false)

  const sel = selectedElement
  const [fontFamily, setFontFamily] = useState('Arial')
  const [fontSize,   setFontSize]   = useState(12)
  const [bold,       setBold]       = useState(false)
  const [italic,     setItalic]     = useState(false)
  const [underline,  setUnderline]  = useState(false)
  const [color,      setColor]      = useState('#000000')

  useEffect(() => {
    if (!sel) return
    const rawFamily = sel.fontFamily || 'Arial'
    const match = FONTS.find(f => rawFamily.toLowerCase().includes(f.toLowerCase()))
    setFontFamily(match || 'Arial')
    setFontSize(Math.round(sel.fontSize || 12))
    setBold(sel.fontBold   || false)
    setItalic(sel.fontItalic || false)
    setUnderline(sel.fontUnderline || false)
    setColor(sel.color || '#000000')
  }, [sel?.id, sel?.fontBold, sel?.fontItalic, sel?.fontSize, sel?.color])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h' && file) {
        e.preventDefault()
        setReplaceOpen(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [file])

  const handleToolClick = (id) => {
    if (id === 'image') {
      if (!file) { toast.error('Open a PDF first'); return }
      imgInputRef.current?.click()
      return
    }
    if (id === 'sign') {
      if (!file) { toast.error('Open a PDF first'); return }
      setSignModalOpen(true)
      return
    }
    setActiveTool(id)
  }

  const onPickToolbarImage = async (e) => {
    const imgFile = e.target.files?.[0]
    e.target.value = ''
    if (!imgFile) return

    try {
      const bmp = await createImageBitmap(imgFile)
      const canvas = document.createElement('canvas')
      canvas.width = bmp.width
      canvas.height = bmp.height
      canvas.getContext('2d').drawImage(bmp, 0, 0)
      const dataUrl = canvas.toDataURL('image/png')

      let pageW = 595
      let pageH = 842
      try {
        const size = await getPageBaseSize(currentPage)
        if (size?.width) { pageW = size.width; pageH = size.height }
      } catch (_) {}

      const w = Math.min(200, pageW * 0.35)
      const h = w * (bmp.height / bmp.width)

      addAnnotation(currentPage, {
        id: `ann-${Date.now()}`,
        type: 'image',
        x: Math.max(12, (pageW - w) / 2),
        y: Math.max(12, (pageH - h) / 2),
        width: w,
        height: h,
        dataUrl,
      })
      setActiveTool('select')
      toast.success('Image added — drag to move or resize')
    } catch {
      toast.error('Could not load image')
    }
  }

  const applyFormat = (updates) => {
    if (!sel || !selectedElementPage) return
    if (sel.isExtracted && !sel.isEdited) {
      commitExtractedEdit(selectedElementPage, sel, sel.str)
      updateTextBlock(selectedElementPage, `edited-${sel.id}`, updates)
    } else {
      updateTextBlock(selectedElementPage, sel.id, updates)
    }
  }

  const handleFontFamily = (f) => {
    setFontFamily(f)
    const cssMap = {
      'Arial':           'Arial, "Noto Sans", Helvetica, sans-serif',
      'Helvetica':       'Helvetica, Arial, sans-serif',
      'Times New Roman': '"Times New Roman", "Noto Serif", Times, serif',
      'Georgia':         'Georgia, "Noto Serif", serif',
      'Courier New':     '"Courier New", Courier, monospace',
      'Verdana':         'Verdana, Arial, sans-serif',
      'Tahoma':          'Tahoma, Arial, sans-serif',
      'Trebuchet MS':    '"Trebuchet MS", Arial, sans-serif',
      'Calibri':         'Calibri, Arial, sans-serif',
      'Cambria':         'Cambria, Georgia, serif',
      'Garamond':        'Garamond, Georgia, serif',
      'Palatino':        '"Palatino Linotype", Georgia, serif',
    }
    applyFormat({ fontFamily: cssMap[f] || f, fontName: f })
  }

  const handleFontSize = (v) => {
    const n = Math.max(4, Math.min(200, Number(v)))
    setFontSize(n)
    applyFormat({ fontSize: n })
  }

  const handleBold = () => { const next = !bold; setBold(next); applyFormat({ fontBold: next }) }
  const handleItalic = () => { const next = !italic; setItalic(next); applyFormat({ fontItalic: next }) }
  const handleUnderline = () => { const next = !underline; setUnderline(next); applyFormat({ fontUnderline: next }) }
  const handleColor = (v) => { setColor(v); applyFormat({ color: v }) }

  const handleUndo = () => { if (!undoEdit()) { toast('Nothing to undo'); return } toast('Undone', { duration: 800 }) }
  const handleRedo = () => { if (!redoEdit()) { toast('Nothing to redo'); return } toast('Redone', { duration: 800 }) }

  const handleClosePdf = () => {
    reset()
    setReplaceOpen(false)
    toast('PDF closed', { duration: 1000 })
  }

  const handleReplaceAll = async (e) => {
    e.preventDefault()
    if (!file || !findText) return
    setReplacing(true)

    try {
      const regex = new RegExp(escapeRegExp(findText), matchCase ? 'g' : 'gi')
      let count = 0

      for (let p = 1; p <= pageCount; p++) {
        const layer = editLayers[p]
        const editedOriginalIds = new Set(
          (layer?.texts || []).filter(t => t.isEdited && t.originalId).map(t => t.originalId)
        )

        for (const block of (layer?.texts || [])) {
          if (!block.str) continue
          regex.lastIndex = 0
          if (regex.test(block.str)) {
            regex.lastIndex = 0
            const nextStr = block.str.replace(regex, replaceText)
            updateTextBlock(p, block.id, { str: nextStr })
            count++
          }
        }

        const extracted = await extractTextItems(p)
        for (const block of extracted) {
          if (editedOriginalIds.has(block.id) || !block.str) continue
          regex.lastIndex = 0
          if (regex.test(block.str)) {
            regex.lastIndex = 0
            const nextStr = block.str.replace(regex, replaceText)
            commitExtractedEdit(p, block, nextStr)
            count++
          }
        }
      }

      if (count === 0) toast.error(`No matches found for "${findText}"`)
      else toast.success(`Replaced ${count} match${count > 1 ? 'es' : ''}`)
    } catch (err) {
      toast.error('Replace failed: ' + err.message)
    } finally {
      setReplacing(false)
    }
  }

  const handleExport = async () => {
    if (!file) { toast.error('No PDF loaded'); return }
    const tid = toast.loading('Exporting PDF...')
    try {
      const bytes = await exportPdf(file, editLayers, pageCount, pageBgs, blockBgs)
      downloadBytes(bytes, `konvertfile-${fileName || 'edited.pdf'}`)
      toast.success('PDF downloaded!', { id: tid })
    } catch (e) {
      toast.error('Export failed: ' + e.message, { id: tid })
    }
  }

  const handleOcr = async () => {
    if (!file || ocrRunning) return
    setOcrRunning(true); setOcrProgress(0)
    const tid = toast.loading('Starting OCR...')
    try {
      const { canvas } = await renderPage(currentPage, 1)
      const words = await ocrCanvas(canvas, pct => {
        setOcrProgress(pct)
        toast.loading(`OCR: ${pct}%`, { id: tid })
      })
      if (!words.length) { toast.error('No text found', { id: tid }); return }
      words.forEach(w => addTextBlock(currentPage, w))
      toast.success(`Found ${words.length} words`, { id: tid })
    } catch (e) {
      toast.error('OCR failed: ' + e.message, { id: tid })
    } finally { setOcrRunning(false); setOcrProgress(0) }
  }

  const hasSelection = !!sel

  return (
    <>
      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={onPickToolbarImage}
      />

      <div className={styles.toolbar}>
        {/* Row 1 on mobile: File controls & Download */}
        <div className={styles.mobileTopRow}>
          <button
            className={`${styles.toolBtn} ${styles.mobileOnly} ${mobilePagesOpen ? styles.active : ''}`}
            onClick={() => setMobilePagesOpen(!mobilePagesOpen)}
            title="Pages" aria-label="Toggle pages panel"
          >
            <PanelLeft size={16} />
          </button>

          <DropZone compact />

          {file && (
            <button
              className={styles.toolBtn}
              onClick={handleClosePdf}
              title="Close PDF"
              aria-label="Close PDF"
            >
              <X size={15} />
            </button>
          )}

          <div className={styles.mobileTopSpacer} />

          <button
            className={`${styles.toolBtn} ${styles.mobileOnly} ${mobilePropertiesOpen ? styles.active : ''}`}
            onClick={() => setMobilePropertiesOpen(!mobilePropertiesOpen)}
            title="Properties" aria-label="Toggle properties panel"
          >
            <SlidersHorizontal size={16} />
          </button>

          <button className={`${styles.exportBtn} ${styles.mobileOnly}`} onClick={handleExport} disabled={!file}>
            <Download size={14} /> Download
          </button>
        </div>

        <div className={styles.sep} />

        {/* Row 2 on mobile: All Drawing / Editing Tools Visible! */}
        <div className={styles.toolGroup}>
          {TOOLS.map(({ id, icon: Icon, label }) => (
            <button key={id}
              className={`${styles.toolBtn} ${activeTool === id ? styles.active : ''}`}
              onClick={() => handleToolClick(id)} title={label} aria-label={label}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>

        <div className={`${styles.sep} ${styles.desktopOnly}`} />

        <select
          className={`${styles.select} ${styles.desktopOnly}`}
          value={fontFamily}
          onChange={e => handleFontFamily(e.target.value)}
          disabled={!hasSelection}
          title="Font family" aria-label="Font family"
        >
          {FONTS.map(f => <option key={f} value={f}>{f}</option>)}
        </select>

        <input
          type="number"
          className={`${styles.numInput} ${styles.desktopOnly}`}
          value={fontSize}
          min={4} max={200}
          disabled={!hasSelection}
          onChange={e => handleFontSize(e.target.value)}
          title="Font size" aria-label="Font size"
        />

        <button
          className={`${styles.fmtBtn} ${styles.desktopOnly} ${bold ? styles.fmtActive : ''}`}
          onClick={handleBold} disabled={!hasSelection}
          title="Bold" aria-label="Bold" aria-pressed={bold}
        >
          <Bold size={14} />
        </button>

        <button
          className={`${styles.fmtBtn} ${styles.desktopOnly} ${italic ? styles.fmtActive : ''}`}
          onClick={handleItalic} disabled={!hasSelection}
          title="Italic" aria-label="Italic" aria-pressed={italic}
        >
          <Italic size={14} />
        </button>

        <button
          className={`${styles.fmtBtn} ${styles.desktopOnly} ${underline ? styles.fmtActive : ''}`}
          onClick={handleUnderline} disabled={!hasSelection}
          title="Underline" aria-label="Underline" aria-pressed={underline}
        >
          <Underline size={14} />
        </button>

        <div className={`${styles.sep} ${styles.desktopOnly}`} />

        <input
          type="color"
          className={`${styles.colorPicker} ${styles.desktopOnly}`}
          value={color} disabled={!hasSelection}
          onChange={e => handleColor(e.target.value)}
          title="Text color" aria-label="Text color"
        />

        <div className={styles.sep} />

        <div className={styles.actionGroup}>
          <button className={styles.toolBtn} onClick={handleUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
            <Undo2 size={15} />
          </button>
          <button className={styles.toolBtn} onClick={handleRedo} title="Redo (Ctrl+Y)" aria-label="Redo">
            <Redo2 size={15} />
          </button>

          <button className={styles.toolBtn} onClick={() => setZoom(zoom - 0.2)} title="Zoom out" aria-label="Zoom out"><ZoomOut size={15} /></button>
          <span className={styles.zoomLabel}>{Math.round(zoom * 100)}%</span>
          <button className={styles.toolBtn} onClick={() => setZoom(zoom + 0.2)} title="Zoom in" aria-label="Zoom in"><ZoomIn size={15} /></button>

          <div className={styles.desktopOnly}>
            <ShortcutsHelp />
          </div>

          <div className={styles.spacer} />

          <button
            className={`${styles.aiBtn} ${replaceOpen ? styles.aiBtnActive : ''}`}
            onClick={() => setReplaceOpen(v => !v)}
            disabled={!file}
            title="Find & Replace text (Ctrl+H)"
          >
            <Search size={13} /> Replace
          </button>

          <button
            className={`${styles.aiBtn} ${ocrRunning ? styles.aiBtnActive : ''}`}
            onClick={handleOcr} disabled={ocrRunning || !file}
          >
            {ocrRunning
              ? <><Loader2 size={13} className={styles.spin} /> {ocrProgress}%</>
              : <><Scan size={13} /> OCR</>}
          </button>

          <button className={`${styles.exportBtn} ${styles.desktopOnly}`} onClick={handleExport} disabled={!file}>
            <Download size={14} /> Download PDF
          </button>
        </div>
      </div>

      {/* Helpful 1-line hint when an active drawing/editing tool is chosen */}
      {file && TOOL_HINTS[activeTool] && (
        <div className={styles.toolHintBar}>
          <span>{TOOL_HINTS[activeTool]}</span>
          <button type="button" onClick={() => setActiveTool('select')} className={styles.toolHintDone}>
            Done
          </button>
        </div>
      )}

      {replaceOpen && file && (
        <form
          onSubmit={handleReplaceAll}
          style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
            padding: '8px 12px', background: '#fafafa', borderBottom: '1px solid #e4e4e7', fontSize: 13,
          }}
        >
          <input
            type="text"
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            placeholder="Find text..."
            autoFocus
            style={{
              height: 36, padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4d8',
              background: '#ffffff', color: '#18181b', fontSize: 16, flex: '1 1 140px',
            }}
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with (empty = delete)..."
            style={{
              height: 36, padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4d8',
              background: '#ffffff', color: '#18181b', fontSize: 16, flex: '1 1 150px',
            }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#52525b', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(e) => setMatchCase(e.target.checked)}
              style={{ accentColor: '#EA580C' }}
            />
            Match case
          </label>
          <button
            type="submit"
            disabled={replacing || !findText}
            style={{
              height: 36, padding: '0 14px', borderRadius: 6, background: '#EA580C',
              color: '#ffffff', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              opacity: replacing || !findText ? 0.5 : 1,
            }}
          >
            {replacing ? 'Replacing...' : 'Replace All'}
          </button>
          <button
            type="button"
            onClick={() => setReplaceOpen(false)}
            style={{ marginLeft: 'auto', color: '#71717a', padding: 6, cursor: 'pointer' }}
            aria-label="Close Find and Replace"
          >
            <X size={16} />
          </button>
        </form>
      )}
    </>
  )
}