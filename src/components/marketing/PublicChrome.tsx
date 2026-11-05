import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import styles from './marketing.module.css'

export function PublicHeader({ signedIn = false, pricing = false }: { signedIn?: boolean; pricing?: boolean }) {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" aria-label="Doodlepad Microschools home"><Logo height={32} /></Link>
        <nav aria-label="Main navigation" className={styles.navigation}>
          <Link href="/#essentials" className={styles.featuresLink}>The essentials</Link>
          <Link href="/pricing" aria-current={pricing ? 'page' : undefined}>Pricing</Link>
          <Link href={signedIn ? '/dashboard' : '/login'} className={styles.signIn}>
            {signedIn ? 'Go to portal' : 'Sign in'}<ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <Link href="/" aria-label="Doodlepad Microschools home"><Logo variant="reversed" height={28} /></Link>
        <div className={styles.footerLinks}><Link href="/pricing">Pricing</Link><Link href="/pilot">Founding pilot</Link></div>
        <p>© {new Date().getFullYear()} Doodlepad Microschools</p>
      </div>
    </footer>
  )
}
