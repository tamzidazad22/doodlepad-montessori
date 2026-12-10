import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { ClientErrorTelemetry } from '@/components/telemetry/ClientErrorTelemetry'

const jakarta = localFont({
  src: './fonts/PlusJakartaSans-Variable.ttf',
  weight: '200 800',
  display: 'swap',
  variable: '--font-jakarta',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://school.doodlepad.ai'),
  title: 'Doodlepad Microschools',
  description: 'Plan curriculum, manage students, and communicate with parents — built for microschool operators.',
  alternates: { canonical: './' },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon.png' },
    ],
    apple: '/icon.png',
  },
  verification: { google: 'google34bb926164a87a41' },
  openGraph: {
    title: 'Doodlepad Microschools',
    description: 'Plan curriculum, manage students, and communicate with parents — built for microschool operators.',
    url: 'https://school.doodlepad.ai',
    siteName: 'Doodlepad Microschools',
    locale: 'en_US',
    type: 'website',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full ${jakarta.variable}`}>
      <body className="h-full">
        <ClientErrorTelemetry />
        {children}
      </body>
    </html>
  )
}
