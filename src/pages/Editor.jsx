import React, { useEffect, useCallback, useState } from 'react'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { usePdfStore } from '../store/pdfStore.js'
import { loadPdf, getPageBaseSize } from '../lib/pdfRenderer.js'
import Navbar from '../components/layout/Navbar.jsx'
import EditorToolbar from '../components/editor/EditorToolbar.jsx'
import PageThumbnails from '../components/editor/PageThumbnails.jsx'
import PdfCanvas from '../components/editor/PdfCanvas.jsx'
import PropertiesPanel from '../components/editor/PropertiesPanel.jsx'
import DropZone from '../components/ui/DropZone.jsx'
import styles from './Editor.module.css'

export default function Editor() {
  const {
    file, setPageCount, fileName, currentPage, setCurrentPage, pageCount,
    mobilePagesOpen, mobilePropertiesOpen,
    closeMobilePanels, setZoom,
  } = usePdfStore()
  const [pdfReady, setPdfReady] = useState(false)

  useEffect(() => {
    if (!file) { setPdfReady(false); return }
    setPdfReady(false)

    loadPdf(file)
      .then(async (doc) => {
        setPageCount(doc.numPages)

        if (window.innerWidth <= 768) {
          try {
            const { width } = await getPageBaseSize(1)
            const available = window.innerWidth - 40
            const fitZoom = available / width
            setZoom(fitZoom)
          } catch (_) {}
        }

        requestAnimationFrame(() => {
          requestAnimationFrame(() => setPdfReady(true))
        })
        toast.success(`Loaded ${doc.numPages} page${doc.numPages > 1 ? 's' : ''}`)
      })
      .catch((e) => toast.error('Failed to parse PDF: ' + e.message))
  }, [file, setPageCount])

  const handleKeyDown = useCallback((e) => {
    if (e.target.isContentEditable) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      if (currentPage < pageCount) setCurrentPage(currentPage + 1)
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (currentPage > 1) setCurrentPage(currentPage - 1)
    }
  }, [currentPage, pageCount, setCurrentPage])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  return (
    <div className={styles.page}>
      <Navbar variant="app" />
      <EditorToolbar />

      <div className={styles.workspace}>
        {file ? (
          <>
            <div
              className={`${styles.backdrop} ${(mobilePagesOpen || mobilePropertiesOpen) ? styles.backdropShow : ''}`}
              onClick={closeMobilePanels}
            />

            <aside className={`${styles.leftPanel} ${mobilePagesOpen ? styles.mobileOpen : ''}`}>
              <button
                className={styles.drawerClose}
                onClick={closeMobilePanels}
                aria-label="Close pages panel"
              >
                <X size={16} />
              </button>
              <PageThumbnails />
            </aside>

            <main className={styles.canvas}>
              {pdfReady && <PdfCanvas />}
              {!pdfReady && (
                <div className={styles.loadingCanvas}>
                  <div className={styles.loadingSpinner} />
                  <span>Loading PDF…</span>
                </div>
              )}
            </main>

            <aside className={`${styles.rightPanel} ${mobilePropertiesOpen ? styles.mobileOpen : ''}`}>
              <button
                className={styles.drawerClose}
                onClick={closeMobilePanels}
                aria-label="Close properties panel"
              >
                <X size={16} />
              </button>
              <PropertiesPanel />
            </aside>
          </>
        ) : (
          <div className={styles.emptyState}>
            <div className={styles.emptyContent}>
              <h2 className={styles.emptyTitle}>Open a PDF to start editing</h2>
              <p className={styles.emptySub}>
                Files are processed entirely in your browser — never uploaded anywhere.
              </p>
              <DropZone />
            </div>
          </div>
        )}
      </div>

      {file && (
        <div className={styles.statusBar}>
          <span className={styles.statusFile}>📄 {fileName}</span>

          <div className={styles.statusCenter}>
            <button
              type="button"
              className={styles.pageNavBtn}
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(currentPage - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft size={14} />
            </button>
            <span>Page {currentPage} of {pageCount}</span>
            <button
              type="button"
              className={styles.pageNavBtn}
              disabled={currentPage >= pageCount}
              onClick={() => setCurrentPage(currentPage + 1)}
              aria-label="Next page"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <span className={styles.statusRight}>
            <span className={styles.privacyDot} />
            <span className={styles.statusRightText}>Processed locally — never uploaded</span>
          </span>
        </div>
      )}
    </div>
  )
}