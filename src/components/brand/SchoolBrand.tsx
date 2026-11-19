type SchoolBrandProps = {
  name: string | null | undefined
  logoUrl: string | null | undefined
  fallbackName?: string
}

export function SchoolBrand({ name, logoUrl, fallbackName = 'School portal' }: SchoolBrandProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="h-10 w-auto max-w-32 shrink-0 object-contain" />
      )}
      <span className="min-w-0 break-words text-lg font-extrabold tracking-tight text-[var(--navy)] sm:text-xl">
        {name?.trim() || fallbackName}
      </span>
    </div>
  )
}

export function PoweredByDoodlepad() {
  return (
    <p className="text-xs font-medium text-[var(--slate)]">
      Powered by <span className="font-semibold">Doodlepad</span>
    </p>
  )
}
