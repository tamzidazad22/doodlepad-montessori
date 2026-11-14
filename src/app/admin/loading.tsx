import BrandLoader from '@/components/brand/BrandLoader'

export default function AdminLoading() {
  return (
    <BrandLoader
      fullPage
      message="Loading platform admin…"
      submessage="Preparing system controls"
    />
  )
}
