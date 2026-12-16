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

const FAQS = [
  {
    q: 'Is KonvertFile PDF Editor really free with no watermarks?',
    a: 'Yes. You can edit existing PDF text, find and replace words, reorder or delete pages, run OCR, and download your finished PDF for free with zero watermarks or credit card trials.',
  },
  {
    q: 'Are my PDFs uploaded to a server?',
    a: 'No. All PDF parsing, text editing, OCR, and exporting happen 100% locally inside your browser. Confidential contracts and IDs never leave your device.',
  },
  {
    q: 'Can I edit existing text inside a PDF like Word?',
    a: 'Yes. Click any text block inside the PDF, double-click to rewrite it, or use the Replace button (Ctrl+H) to find and replace text across all pages while preserving font size and style.',
  },
  {
    q: 'Does it work on mobile phones?',
    a: 'Yes. You can view, edit, zoom, and flip through PDF pages using the bottom ‹ / › buttons on both mobile and desktop browsers.',
  },
]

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
    <div className={`${styles.page} ${file ? styles.pageEditing : ''}`}>
      <Navbar />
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
              <h1 className={styles.emptyTitle}>Free In-Place PDF Text Editor</h1>
              <p className={styles.emptySub}>
                Click existing PDF text to edit it like Word, find &amp; replace, reorder pages, or redact — processed 100% in your browser.
              </p>
              <DropZone />
            </div>

            {/* Visible SEO, Comparison & FAQs (only shown before a PDF is opened) */}
            <div className={styles.seoWrap}>
              <section className={styles.seoCard}>
                <h2>How can I edit existing text in a PDF without paying?</h2>
                <p>
                  KonvertFile PDF Editor runs completely inside your browser, detecting embedded PDF fonts and sizes so you can double-click any existing line to rewrite or delete it, use Find &amp; Replace across all pages, reorder pages, or run local OCR—with zero watermarks, zero uploads, and no credit card required.
                </p>
              </section>

              <section className={styles.seoTableWrap}>
                <div className={styles.seoTableHeader}>KonvertFile PDF Editor vs. Paid PDF Editors</div>
                <table className={styles.seoTable}>
                  <thead>
                    <tr>
                      <th>Feature</th>
                      <th>KonvertFile Editor</th>
                      <th>Paid PDF Sites</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Edit Existing PDF Text</td>
                      <td className={styles.good}>Free (Unlimited)</td>
                      <td>Paywalled / Trial Trap</td>
                    </tr>
                    <tr>
                      <td>File Privacy</td>
                      <td className={styles.good}>0 bytes uploaded (Local)</td>
                      <td>Uploaded to cloud servers</td>
                    </tr>
                    <tr>
                      <td>Watermarks &amp; Signup</td>
                      <td className={styles.good}>None</td>
                      <td>Required or watermarked</td>
                    </tr>
                    <tr>
                      <td>Find &amp; Replace / Reorder / OCR</td>
                      <td className={styles.good}>Included Free</td>
                      <td>Pro subscription only</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className={styles.faqSection}>
                <h2>Frequently Asked Questions</h2>
                <div className={styles.faqList}>
                  {FAQS.map((item) => (
                    <div key={item.q} className={styles.faqItem}>
                      <h3>{item.q}</h3>
                      <p>{item.a}</p>
                    </div>
                  ))}
                </div>
              </section>

              <footer className={styles.seoFooter}>
                <span>KonvertFile · 100% browser-local PDF tools</span>
                <div className={styles.seoFooterLinks}>
                  <a href="https://konvertfile.com">All Converters</a>
                  <a href="https://konvertfile.com/en/compress-pdf">Compress PDF</a>
                  <a href="https://konvertfile.com/en/merge-pdf">Merge PDF</a>
                  <a href="https://konvertfile.com/privacy">Privacy</a>
                </div>
              </footer>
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