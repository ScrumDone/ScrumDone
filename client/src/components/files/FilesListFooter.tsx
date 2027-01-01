type FilesListFooterProps = {
  loadedCount: number
  totalCount: number
  hasMore: boolean
  isLoadingMore: boolean
  onLoadMore: () => void
  /** Filtry, które działają w przeglądarce, czyli tylko na wczytanych plikach. */
  localFilters: string
}

const FilesListFooter = ({
  loadedCount,
  totalCount,
  hasMore,
  isLoadingMore,
  onLoadMore,
  localFilters,
}: FilesListFooterProps) => {
  if (!hasMore) return null

  return (
    <div className="mt-6 flex flex-col items-center gap-2 text-center">
      <p className="text-sm text-slate-500">
        Wczytano {loadedCount} z {totalCount} plików. {localFilters} obejmują tylko wczytane pliki.
      </p>
      <button
        type="button"
        onClick={onLoadMore}
        disabled={isLoadingMore}
        className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
      >
        {isLoadingMore ? 'Ładowanie…' : 'Załaduj więcej'}
      </button>
    </div>
  )
}

export default FilesListFooter
