import { Skeleton } from './Skeleton'

type LoadingStateVariant = 'cards' | 'list' | 'page' | 'table'

const skeletonRows = [0, 1, 2, 3]
const tableColumns = [0, 1, 2, 3]

export function LoadingState({
  label = 'Chargement en cours…',
  variant = 'list',
}: {
  label?: string
  variant?: LoadingStateVariant
}) {
  return <div className={`ui-loading-state ui-loading-state-${variant}`} role="status" aria-live="polite" aria-busy="true">
    <span className="ui-loading-state-label">{label}</span>
    {variant === 'table' && <div className="ui-loading-table" aria-hidden="true">
      <div className="ui-loading-table-row ui-loading-table-heading">{tableColumns.map((column) => <Skeleton className="ui-loading-line" key={column} />)}</div>
      {skeletonRows.map((row) => <div className="ui-loading-table-row" key={row}>
        {tableColumns.map((column) => <Skeleton className={`ui-loading-line ui-loading-table-cell-${column}`} key={column} />)}
      </div>)}
    </div>}
    {variant === 'list' && <div className="ui-loading-list">
      {skeletonRows.map((row) => <div className="ui-loading-list-row" key={row}>
        <Skeleton className="ui-loading-avatar" />
        <div className="ui-loading-copy">
          <Skeleton className="ui-loading-line ui-loading-line-title" />
          <Skeleton className="ui-loading-line ui-loading-line-detail" />
          <Skeleton className="ui-loading-line ui-loading-line-short" />
        </div>
      </div>)}
    </div>}
    {variant === 'cards' && <div className="ui-loading-card-grid" aria-hidden="true">
      {skeletonRows.slice(0, 3).map((row) => <div className="ui-loading-card" key={row}>
        <div className="ui-loading-card-heading"><Skeleton className="ui-loading-avatar" /><Skeleton className="ui-loading-line ui-loading-line-title" /></div>
        <Skeleton className="ui-loading-line" />
        <Skeleton className="ui-loading-line ui-loading-line-detail" />
        <Skeleton className="ui-loading-line ui-loading-line-action" />
      </div>)}
    </div>}
    {variant === 'page' && <div className="ui-loading-page" aria-hidden="true">
      <div className="ui-loading-page-heading">
        <div className="ui-loading-copy">
          <Skeleton className="ui-loading-line ui-loading-line-eyebrow" />
          <Skeleton className="ui-loading-line ui-loading-line-page-title" />
          <Skeleton className="ui-loading-line ui-loading-line-detail" />
        </div>
        <Skeleton className="ui-loading-line ui-loading-line-action" />
      </div>
      <div className="ui-loading-page-metrics">
        {skeletonRows.slice(0, 3).map((row) => <div className="ui-loading-metric" key={row}>
          <Skeleton className="ui-loading-line ui-loading-line-detail" />
          <Skeleton className="ui-loading-line ui-loading-line-metric" />
        </div>)}
      </div>
      <div className="ui-loading-page-content">
        {skeletonRows.slice(0, 3).map((row) => <div className="ui-loading-list-row" key={row}>
          <Skeleton className="ui-loading-avatar" />
          <div className="ui-loading-copy">
            <Skeleton className="ui-loading-line ui-loading-line-title" />
            <Skeleton className="ui-loading-line ui-loading-line-detail" />
          </div>
        </div>)}
      </div>
    </div>}
  </div>
}
