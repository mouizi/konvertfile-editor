import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FileText, ArrowLeft } from 'lucide-react'
import styles from './Navbar.module.css'

export default function Navbar({ variant = 'app' }) {
  const location = useLocation()

  return (
    <nav className={`${styles.nav} ${variant === 'landing' ? styles.landing : ''}`}>
      <div className={styles.left}>
        <Link to="/" className={styles.logo}>
          <div className={styles.logoMark}>
            <FileText size={14} />
          </div>
          <span className={styles.logoName}>KonvertFile</span>
          <span className={styles.logoBeta}>editor</span>
        </Link>

        <div className={styles.tabs}>
          <Link
            to="/"
            className={`${styles.tab} ${location.pathname === '/' || location.pathname === '/editor' ? styles.active : ''}`}
          >
            Text Editor
          </Link>
          <Link
            to="/tools"
            className={`${styles.tab} ${location.pathname.startsWith('/tools') ? styles.active : ''}`}
          >
            PDF Utilities
          </Link>
        </div>
      </div>

      <div className={styles.right}>
        <div className={styles.privacyBadge}>
          <div className={styles.dot} />
          <span>100% local processing</span>
        </div>

        <a
          href="https://konvertfile.com"
          className={styles.githubBtn}
        >
          <ArrowLeft size={14} />
          <span>All KonvertFile Tools</span>
        </a>
      </div>
    </nav>
  )
}