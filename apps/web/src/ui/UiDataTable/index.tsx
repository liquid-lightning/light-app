import {
  FlexRender,
  type RowData,
  type TableFeatures,
  type TableOptions,
  useTable,
} from '@tanstack/react-table'
import { row_getIsSelected, row_getVisibleCells } from '@tanstack/react-table/static-functions'

import { useTranslate } from '@/localization/utils'
import {
  UiTable,
  UiTableBody,
  UiTableCell,
  UiTableHead,
  UiTableHeader,
  UiTableRow,
} from '@/ui/UiTable/base'

// Static row helpers work whether or not the caller registered the
// column-visibility / row-selection features.
function DataTable<TFeatures extends TableFeatures, TData extends RowData>(
  tableOptions: TableOptions<TFeatures, TData>,
) {
  const table = useTable(tableOptions)
  const { translate } = useTranslate()

  return (
    <div className='overflow-hidden rounded-md border'>
      <UiTable>
        <UiTableHeader className='bg-[#F9FAFD]'>
          {table.getHeaderGroups().map(headerGroup => (
            <UiTableRow key={headerGroup.id}>
              {headerGroup.headers.map(header => {
                return (
                  <UiTableHead key={header.id}>
                    {header.isPlaceholder ? null : <FlexRender header={header} />}
                  </UiTableHead>
                )
              })}
            </UiTableRow>
          ))}
        </UiTableHeader>
        <UiTableBody>
          {table.getRowModel().rows?.length ? (
            table.getRowModel().rows.map(row => (
              <UiTableRow key={row.id} data-state={row_getIsSelected(row) ? 'selected' : undefined}>
                {row_getVisibleCells(row).map(cell => (
                  <UiTableCell key={cell.id}>
                    <FlexRender cell={cell} />
                  </UiTableCell>
                ))}
              </UiTableRow>
            ))
          ) : (
            <UiTableRow>
              <UiTableCell colSpan={tableOptions.columns.length} className='h-24 text-center'>
                {translate('No results.')}
              </UiTableCell>
            </UiTableRow>
          )}
        </UiTableBody>
      </UiTable>
    </div>
  )
}

export { DataTable as UiDataTable }
