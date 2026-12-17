import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react'
import { Trash2, Copy, Pencil } from 'lucide-react'
import toast from 'react-hot-toast'
import { usePdfStore } from '../../store/pdfStore.js'

export default function TextBlock({
  block, pageNum,
  isExtracted = false,
  pageBg = 'white',
  getLocalBg,
  forceEdit = false,
  onEditStart,
  onEditEnd,
}) {
  const {
    selectedElement, setSelectedElement,
    updateTextBlock, commitExtractedEdit,
    zoom,
  } = usePdfStore()

  const divRef = useRef(null)
  const dragRef = useRef(null)
  const posRef = useRef({ x: block.x, y: block.y })

  const [editing, setEditing] = useState(false)
  const [draftText, setDraftText] = useState(block.str)
  const [hovered, setHovered] = useState(false)
  const [pos, setPos] = useState({ x: block.x, y: block.y })
  const [dragging, setDragging] = useState(false)

  const isSelected = selectedElement?.id === block.id

  useEffect(() => {
    if (!dragging) {
      const next = { x: block.x, y: block.y }
      posRef.current = next
      setPos(next)
    }
  }, [block.x, block.y, dragging])

  useEffect(() => { if (!editing) setDraftText(block.str) }, [block.str, editing])

  useEffect(() => {
    if (forceEdit && !editing) startEdit()
    else if (!forceEdit && editing) doCommit()
  }, [forceEdit])

  useEffect(() => {
    if (!editing || !divRef.current) return
    const el = divRef.current
    requestAnimationFrame(() => {
      el.focus()
      try {
        const range = document.createRange()
        range.selectNodeContents(el)
        range.collapse(false)
        const sel = window.getSelection()
        sel?.removeAllRanges()
        sel?.addRange(range)
      } catch (_) {}
    })
  }, [editing])

  useEffect(() => { if (!isSelected && editing) doCommit() }, [isSelected])

  const startEdit = () => {
    setEditing(true)
    onEditStart?.()
  }

  const doCommit = useCallback(() => {
    if (!editing) return
    setEditing(false)
    onEditEnd?.()
    const raw = divRef.current?.innerText ?? draftText
    const newStr = raw.replace(/\n+$/, '').replace(/\r/g, '')
    setDraftText(newStr)
    if (newStr === block.str) return

    if (isExtracted) {
      commitExtractedEdit(pageNum, block, newStr)
      toast.success('Saved', { duration: 1000 })
    } else {
      updateTextBlock(pageNum, block.id, { str: newStr })
    }
  }, [editing, draftText, block, isExtracted, pageNum, commitExtractedEdit, updateTextBlock, onEditEnd])

  const doCancel = useCallback(() => {
    setEditing(false)
    onEditEnd?.()
    setDraftText(block.str)
    if (divRef.current) divRef.current.innerText = block.str
  }, [block.str, onEditEnd])

  const handleClick = (e) => {
    e.stopPropagation()
    if (!isSelected) setSelectedElement(block, pageNum)
  }

  const handleDoubleClick = (e) => {
    e.stopPropagation()
    setSelectedElement(block, pageNum)
    startEdit()
  }

  const handleMouseEnter = () => setHovered(true)
  const handleMouseLeave = () => setHovered(false)

  const handleKeyDown = (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.preventDefault(); doCancel() }
    if (e.key === 'Enter' && !e.shiftKey && editing) { e.preventDefault(); doCommit() }
  }

  const handleBlur = (e) => {
    if (divRef.current?.contains(e.relatedTarget)) return
    doCommit()
  }

  const handlePointerDown = (e) => {
    if (editing) return
    e.preventDefault()
    e.stopPropagation()
    dragRef.current = {
      ox: e.clientX / zoom - posRef.current.x,
      oy: e.clientY / zoom - posRef.current.y,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    }
    setDragging(true)
  }

  useEffect(() => {
    if (!dragging) return

    const onMove = (e) => {
      const d = dragRef.current
      if (!d) return
      if (Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY) > 3) {
        d.moved = true
      }
      const next = {
        x: e.clientX / zoom - d.ox,
        y: e.clientY / zoom - d.oy,
      }
      posRef.current = next
      setPos(next)
    }

    const onUp = () => {
      const d = dragRef.current
      const finalPos = posRef.current
      dragRef.current = null
      setDragging(false)

      if (!d?.moved) {
        setSelectedElement(block, pageNum)
        return
      }

      if (isExtracted) {
        // Commit original block first so its old spot is covered cleanly, then move the editable copy
        commitExtractedEdit(pageNum, block, block.str)
        updateTextBlock(pageNum, `edited-${block.id}`, { x: finalPos.x, y: finalPos.y })
      } else {
        updateTextBlock(pageNum, block.id, { x: finalPos.x, y: finalPos.y })
      }
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragging, zoom, pageNum, block, isExtracted, commitExtractedEdit, updateTextBlock, setSelectedElement])

  const fontFamily = block.fontFamily || 'Arial, Helvetica, sans-serif'
  const fontWeight = block.fontBold ? 700 : 400
  const fontStyle = block.fontItalic ? 'italic' : 'normal'
  const fontSize = Math.max(block.fontSize || 12, 4)

  const isUserAdded = !isExtracted || block.isEdited

  const localBg = useMemo(() => {
    if (getLocalBg) {
      const w = block.width || fontSize * draftText.length * 0.6
      const h = block.height || fontSize * 1.1
      return getLocalBg(pos.x, pos.y, w, h)
    }
    return pageBg || 'white'
  }, [getLocalBg, pos.x, pos.y, block.width, block.height, fontSize, draftText.length, pageBg])

  const fitOverflow = useMemo(() => {
    const maxWidth = block.maxEditWidth || block.originalWidth || block.width
    if (!maxWidth || (!block.isEdited && !isExtracted)) return false
    const lines = String(draftText || '').replace(/\r/g, '').split('\n')
    const avgAdvance = block.averageAdvance || (block.originalStr?.length ? maxWidth / block.originalStr.length : fontSize * 0.55)
    const estimatedWidth = Math.max(...lines.map(line => line.length * avgAdvance), 0)
    const lineHeight = block.lineHeight || block.height || fontSize * 1.1
    const maxHeight = block.maxEditHeight || block.originalHeight || block.height || lineHeight
    const estimatedHeight = Math.max(lines.length, 1) * lineHeight
    return estimatedWidth > maxWidth * 1.08 || estimatedHeight > maxHeight * 1.12
  }, [
    block.maxEditWidth, block.originalWidth, block.width, block.isEdited,
    block.averageAdvance, block.originalStr, block.lineHeight, block.height,
    block.maxEditHeight, block.originalHeight, isExtracted, draftText, fontSize,
  ])

  let opacity = 1
  let background = 'transparent'
  let borderColor = 'transparent'
  let cursor = 'default'

  if (isUserAdded) {
    opacity = 1
    background = localBg
    borderColor = editing ? '#EA580C' : isSelected ? '#EA580C' : 'rgba(234,88,12,0.35)'
    cursor = editing ? 'text' : 'grab'
  } else if (editing) {
    opacity = 1
    background = localBg
    borderColor = '#EA580C'
    cursor = 'text'
  } else if (isSelected) {
    opacity = 1
    background = 'transparent'
    borderColor = '#EA580C'
    cursor = 'grab'
  } else if (hovered) {
    opacity = 1
    background = localBg
    borderColor = 'rgba(234,88,12,0.6)'
    cursor = 'grab'
  } else {
    opacity = 0
    background = 'transparent'
    borderColor = 'transparent'
    cursor = 'grab'
  }

  const isCommitted = isUserAdded && !editing && !isSelected
  const featherPad = isCommitted ? 2 : 0
  const featherShadow = isCommitted
    ? `0 0 6px 4px ${localBg}`
    : editing
      ? '0 0 0 2px rgba(234,88,12,0.18)'
      : 'none'

  if (isCommitted) borderColor = 'transparent'
  if (fitOverflow && (editing || isSelected)) borderColor = '#f97316'
  if (block.isEdited && !editing) background = 'transparent'

  const baseWidth = block.width || fontSize * draftText.length * 0.6
  const visualTextBox = editing || block.isEdited || !isExtracted
  const widthStyle = visualTextBox
    ? {
        width: 'max-content',
        minWidth: Math.max(fontSize * 0.75, 8),
        maxWidth: 'none',
        clipPath: `inset(0 0 ${Math.max((block.height || fontSize) - fontSize * 1.08, 0)}px 0)`,
      }
    : { width: baseWidth, minWidth: 'unset', maxWidth: 'none' }

  return (
    <div
      ref={divRef}
      contentEditable={editing}
      suppressContentEditableWarning
      spellCheck={editing}
      style={{
        position: 'absolute',
        left: pos.x - featherPad,
        top: pos.y - featherPad,
        ...widthStyle,
        minHeight: Math.max(block.height || fontSize * 1.1, 6) + featherPad * 2,
        lineHeight: 1,
        padding: featherPad,
        margin: 0,
        fontSize,
        fontFamily,
        fontWeight,
        fontStyle,
        textDecoration: block.fontUnderline ? 'underline' : 'none',
        letterSpacing: 0,
        opacity,
        background,
        color: block.color || '#000000',
        border: `1.5px solid ${borderColor}`,
        borderRadius: isCommitted ? 2 : 1,
        cursor: dragging ? 'grabbing' : cursor,
        touchAction: editing ? 'auto' : 'none',
        userSelect: editing ? 'text' : 'none',
        zIndex: editing ? 30 : block.isEdited ? 9 : isSelected ? 12 : 10,
        whiteSpace: 'pre',
        overflow: 'visible',
        outline: 'none',
        boxSizing: 'content-box',
        transition: editing || dragging ? 'none' : 'opacity 80ms, border-color 80ms',
        boxShadow: fitOverflow && (editing || isSelected)
          ? '0 0 0 2px rgba(249,115,22,0.18)'
          : featherShadow,
      }}
      onPointerDown={handlePointerDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      title={fitOverflow ? 'Text may overflow the original PDF run' : editing ? undefined : 'Drag to move · Double-click to edit'}
    >
      <span style={{ position: 'relative', zIndex: 1 }}>{draftText}</span>
    </div>
  )
}

export function TextContextToolbar({ block, pageNum, pos, onEdit }) {
  const {
    removeTextBlock,
    updateTextBlock,
    commitExtractedEdit,
    addTextBlock,
    setSelectedElement,
  } = usePdfStore()

  const handleDelete = () => {
    if (block.isEdited) {
      updateTextBlock(pageNum, block.id, { str: '' })
    } else if (block.isExtracted) {
      commitExtractedEdit(pageNum, block, '')
    } else {
      removeTextBlock(pageNum, block.id)
    }
    setSelectedElement(null, null)
    toast.success('Text deleted')
  }

  const handleDuplicate = () => {
    const clone = {
      ...block,
      id: `new-${Date.now()}`,
      x: pos.x + 14,
      y: pos.y + 14,
      isExtracted: false,
      isEdited: false,
      originalId: undefined,
    }
    addTextBlock(pageNum, clone)
    toast.success('Duplicated')
  }

  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768
  const safeLeft = isMobile
    ? Math.max(4, Math.min(pos.x, window.innerWidth - 210))
    : Math.max(4, pos.x)

  return (
    <div
      style={{
        position: 'absolute',
        left: safeLeft,
        top: Math.max(4, pos.y - 50),
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        background: '#ffffff',
        border: '1px solid #e4e4e7',
        borderRadius: 10,
        padding: '4px 6px',
        zIndex: 40,
        boxShadow: '0 4px 20px rgba(0,0,0,0.14)',
        pointerEvents: 'all',
        whiteSpace: 'nowrap',
        userSelect: 'none',
      }}
      onPointerDown={e => { e.preventDefault(); e.stopPropagation() }}
      onClick={e => e.stopPropagation()}
    >
      <button
        title="Edit text"
        onPointerDown={e => { e.preventDefault(); e.stopPropagation(); onEdit() }}
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          height: 36, padding: '0 10px', border: 'none', borderRadius: 7,
          background: '#EA580C', color: '#ffffff', fontSize: 13, fontWeight: 500,
          cursor: 'pointer', fontFamily: 'var(--font-sans)',
        }}
      >
        <Pencil size={13} />
        Edit
      </button>

      <div style={{ width: 1, height: 22, background: '#e4e4e7', margin: '0 3px' }} />

      <button
        title="Duplicate"
        onPointerDown={e => { e.preventDefault(); e.stopPropagation(); handleDuplicate() }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          minWidth: 36, height: 36, padding: '0 8px', border: 'none', borderRadius: 7,
          background: 'transparent', color: '#52525b', cursor: 'pointer',
        }}
      >
        <Copy size={15} />
      </button>

      <button
        title="Delete text"
        onPointerDown={e => { e.preventDefault(); e.stopPropagation(); handleDelete() }}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          minWidth: 36, height: 36, padding: '0 8px', border: 'none', borderRadius: 7,
          background: 'transparent', color: '#dc2626', cursor: 'pointer',
        }}
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}