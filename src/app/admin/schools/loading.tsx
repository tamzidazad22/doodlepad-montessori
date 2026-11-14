import BrandLoader from '@/components/brand/BrandLoader'

export default function AdminSchoolsLoading() {
  return (
    <BrandLoader
      fullPage
      message="Loading schools…"
      submessage="Syncing campus directory and operational health"
    />
  )
}
