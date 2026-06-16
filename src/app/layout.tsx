import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'DoodlePad — Operating System for Microschools',
  description: 'Plan curriculum, manage students, and communicate with parents — built for microschool operators.',
  icons: {
    icon: '/logo.png',
    apple: '/logo.png',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full">{children}</body>
    </html>
  )
}
