import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import styles from './Navbar.module.css'

export default function Navbar() {
  return (
    <nav className={styles.nav}>
      <div className={styles.left}>
        <Link to="/" className={styles.logo}>
          <div className={styles.logoMark}>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '14px' }}>
              K
            </span>
          </div>
          <span className={styles.logoName}>KonvertFile</span>
          <span className={styles.logoBeta}>editor</span>
        </Link>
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