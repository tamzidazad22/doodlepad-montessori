import { ArrowUpRight, Bell, BookOpen, CalendarDays, Check, CheckCheck, ChevronLeft, ChevronRight, CircleDollarSign, Home, LayoutGrid, MessageSquare, MoreHorizontal, Users } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import styles from './marketing.module.css'

/** A lightweight, illustrative product view. No real school or student data. */
export function HeroPreview() {
  return (
    <figure className={styles.previewFigure}>
      <div className={styles.previewScene} role="img" aria-label="Illustrative operator dashboard connecting a school schedule, a paid family invoice, a student progress update and a shared family announcement.">
        <div aria-hidden="true" className={styles.sceneContent}>
          <div className={styles.visualField} />
          <div className={styles.visualGlow} />
          <svg className={styles.orbits} viewBox="0 0 640 560" fill="none">
            <ellipse cx="330" cy="290" rx="292" ry="205" transform="rotate(-24 330 290)" />
            <ellipse cx="330" cy="290" rx="253" ry="252" transform="rotate(21 330 290)" />
          </svg>
          <div className={styles.dashboard}>
            <div className={styles.dashboardBar}>
              <span className={styles.windowDots}><i /><i /><i /></span>
              <span>Willow learning studio</span><span className={styles.demoBadge}>Demo school</span>
            </div>
            <div className={styles.dashboardBody}>
              <aside className={styles.previewSidebar}>
                <Logo markOnly height={23} />
                <span className={styles.activeNav}><Home size={16} /></span>
                <Users size={16} /><BookOpen size={16} /><CalendarDays size={16} /><CircleDollarSign size={16} /><MessageSquare size={16} />
                <span className={styles.sidebarBottom}><LayoutGrid size={16} /></span>
              </aside>
              <div className={styles.previewMain}>
                <div className={styles.previewGreeting}><div><span className={styles.smallCaps}>YOUR SCHOOL, AT A GLANCE</span><h3>A good day to grow.</h3></div><Bell size={15} /></div>
                <div className={styles.metrics}>
                  <div><span>Active students</span><strong>32 <small>of 50</small></strong><em>Room to grow</em></div>
                  <div><span>Tuition collected</span><strong>$9,600</strong><em><CheckCheck size={11} /> All up to date</em></div>
                </div>
                <div className={styles.previewSchedule}>
                  <div className={styles.scheduleHeading}><strong>Today’s rhythm</strong><span><ChevronLeft size={12} /> Monday <ChevronRight size={12} /></span></div>
                  <div className={styles.timelineRow}><time>09:00</time><div><span className={styles.sessionLine} /><strong>Morning discovery</strong><small>Explorers · Room 1</small></div><span className={styles.liveBadge}>In session</span></div>
                  <div className={styles.timelineRow}><time>10:30</time><div><span className={styles.sessionLine} /><strong>Numbers in nature</strong><small>Trailblazers · Garden</small></div><MoreHorizontal size={14} /></div>
                </div>
                <div className={styles.schoolUpdate}><span className={styles.updateIcon}><MessageSquare size={14} /></span><div><strong>This week at Willow</strong><span>School update shared with 24 families</span></div><CheckCheck size={14} /></div>
              </div>
            </div>
          </div>
          <div className={`${styles.floatingCard} ${styles.progressCard}`}>
            <div className={styles.floatHeading}><span className={styles.floatIcon}><BookOpen size={15} /></span><span>Learning, made visible</span><ArrowUpRight size={13} /></div>
            <strong>Amina’s reading journey</strong><p>Building confidence, one chapter at a time.</p>
            <div className={styles.progressTrack}><span /></div><div className={styles.progressLabels}><span>Reading fluency</span><b>Growing steadily</b></div>
          </div>
          <div className={`${styles.floatingCard} ${styles.invoiceCard}`}>
            <div className={styles.floatHeading}><span className={styles.floatIcon}><CircleDollarSign size={16} /></span><span>One less thing to chase</span></div>
            <div className={styles.invoiceAmount}><strong>$300<span>.00</span></strong><span className={styles.paidBadge}><Check size={11} /> Paid</span></div>
            <p>Monthly tuition · Rivera family</p><div className={styles.invoiceFoot}><span>Recorded in family billing</span><CheckCheck size={13} /></div>
          </div>
          <div className={`${styles.floatingCard} ${styles.sessionCard}`}>
            <span className={styles.sessionIcon}><CalendarDays size={20} /></span><div><span>UP NEXT · 1:00 PM</span><strong>Little scientists</strong><p>Explorers · Discovery room</p></div>
          </div>
        </div>
      </div>
      <figcaption className={styles.previewCaption}><span /> One connected school day. Illustrative school data.</figcaption>
    </figure>
  )
}
