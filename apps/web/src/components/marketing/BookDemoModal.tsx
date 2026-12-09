"use client"

import { useState, useEffect, useCallback, useRef } from 'react'
import { CheckCircle2 } from 'lucide-react'
import styles from './marketing.module.css'

interface Props {
  isOpen: boolean
  onClose: () => void
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 13px',
  borderRadius: 7,
  border: '1px solid #cbd5e1',
  fontSize: 13,
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'inherit',
  color: '#0f172a',
  background: '#fff',
  transition: 'border-color .15s, box-shadow .15s',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 700,
  color: '#374151',
  marginBottom: 6,
}

export function BookDemoModal({ isOpen, onClose }: Props) {
  const [email, setEmail] = useState('')
  const [schoolName, setSchoolName] = useState('')
  const [lookingFor, setLookingFor] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [focused, setFocused] = useState<string | null>(null)
  const backdropRef = useRef<HTMLDivElement>(null)

  const handleClose = useCallback(() => {
    if (loading) return
    onClose()
    setTimeout(() => {
      setEmail('')
      setSchoolName('')
      setLookingFor('')
      setError('')
      setSuccess(false)
    }, 200)
  }, [loading, onClose])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, handleClose])

  if (!isOpen) return null

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/demo-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, schoolName, lookingFor }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Something went wrong. Please try again.'); return }
      setSuccess(true)
    } catch {
      setError('Could not send request. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  function focusStyle(field: string): React.CSSProperties {
    return focused === field
      ? { ...inputStyle, borderColor: '#0e9e72', boxShadow: '0 0 0 3px rgba(14,158,114,0.12)' }
      : inputStyle
  }

  return (
    <>
      <style>{`@keyframes dp-spin{to{transform:rotate(360deg)}}`}</style>
      <div
        ref={backdropRef}
        onClick={(ev) => { if (ev.target === backdropRef.current) handleClose() }}
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(15,23,42,0.6)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          zIndex: 50,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Book a demo"
      >
        <div style={{
          background: '#fff',
          borderRadius: 14,
          padding: 36,
          maxWidth: 480,
          width: '90vw',
          boxShadow: '0 25px 60px -15px rgba(15,23,42,0.35)',
          position: 'relative',
        }}>
          {success ? (
            <div style={{ textAlign: 'center', padding: '12px 0' }}>
              <CheckCircle2 size={44} color="#0e9e72" strokeWidth={1.5} style={{ margin: '0 auto 16px' }} />
              <h2 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.04em', color: '#0f172a', margin: '0 0 12px' }}>
                Demo request received!
              </h2>
              <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.7, margin: '0 0 28px' }}>
                Thanks for reaching out. Tamzid will be in touch shortly to schedule a walkthrough tailored to your school.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className={styles.secondaryButton}
                style={{ width: '100%', cursor: 'pointer', border: '1px solid #cbd5e1' }}
              >
                Close
              </button>
            </div>
          ) : (
            <>
              <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.04em', color: '#0f172a', margin: '0 0 8px' }}>
                Book a demo
              </h2>
              <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, margin: '0 0 28px' }}>
                Tell us about your school and what you're hoping to simplify — Tamzid will follow up with a tailored walkthrough.
              </p>
              <form onSubmit={handleSubmit} noValidate>
                <div style={{ marginBottom: 18 }}>
                  <label htmlFor="dm-email" style={labelStyle}>Work email</label>
                  <input
                    id="dm-email"
                    type="email"
                    required
                    placeholder="e.g. sarah@sageacademics.org"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    onFocus={() => setFocused('email')}
                    onBlur={() => setFocused(null)}
                    style={focusStyle('email')}
                    autoComplete="email"
                  />
                </div>
                <div style={{ marginBottom: 18 }}>
                  <label htmlFor="dm-school" style={labelStyle}>School name</label>
                  <input
                    id="dm-school"
                    type="text"
                    required
                    placeholder="e.g. Sage Mountain Microschool"
                    value={schoolName}
                    onChange={e => setSchoolName(e.target.value)}
                    onFocus={() => setFocused('school')}
                    onBlur={() => setFocused(null)}
                    style={focusStyle('school')}
                    autoComplete="organization"
                  />
                </div>
                <div style={{ marginBottom: 24 }}>
                  <label htmlFor="dm-looking" style={labelStyle}>What are you looking for?</label>
                  <textarea
                    id="dm-looking"
                    required
                    rows={3}
                    placeholder="Tell us about your school, student age range, or what tools you're hoping to simplify..."
                    value={lookingFor}
                    onChange={e => setLookingFor(e.target.value)}
                    onFocus={() => setFocused('looking')}
                    onBlur={() => setFocused(null)}
                    style={{ ...focusStyle('looking'), resize: 'vertical', lineHeight: 1.6 }}
                  />
                </div>
                {error && (
                  <p style={{ fontSize: 12, color: '#dc2626', margin: '-12px 0 16px', lineHeight: 1.5 }}>
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className={styles.primaryButton}
                  style={{ width: '100%', cursor: loading ? 'default' : 'pointer', opacity: loading ? 0.8 : 1, border: 'none', gap: 10 }}
                >
                  {loading ? (
                    <>
                      <span style={{
                        display: 'inline-block', width: 14, height: 14,
                        border: '2px solid rgba(255,255,255,0.3)',
                        borderTopColor: 'white',
                        borderRadius: '50%',
                        animation: 'dp-spin 0.7s linear infinite',
                        flexShrink: 0,
                      }} />
                      Sending…
                    </>
                  ) : 'Send demo request'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </>
  )
}
