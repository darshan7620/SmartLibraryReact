import EmptyState from './EmptyState.jsx'

/**
 * Lightweight table. `columns` is an array of
 * { key, header, render(row), align } and `rows` is the page of data.
 */
function DataTable({ columns, rows, getRowKey, emptyTitle = 'Nothing to show', emptyMessage }) {
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} message={emptyMessage} />
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                style={column.align ? { textAlign: column.align } : undefined}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={getRowKey ? getRowKey(row) : (row.id ?? index)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  style={column.align ? { textAlign: column.align } : undefined}
                >
                  {column.render ? column.render(row) : row[column.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default DataTable
