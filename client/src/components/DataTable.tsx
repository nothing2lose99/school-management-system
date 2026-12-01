import { useState, type ReactNode } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  LinearProgress,
  Menu,
  MenuItem,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Tooltip,
  Typography,
} from '@mui/material';
import { Columns3 } from 'lucide-react';
import { EmptyState, ErrorState } from './States';

export interface DataColumn<T> {
  id: string;
  label: string;
  render: (row: T, index: number) => ReactNode;
  /** Trường dùng để sắp xếp (bỏ trống = không cho sắp xếp) */
  sortKey?: string;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
  minWidth?: number;
  /** Cho phép ẩn cột (mặc định true) */
  hideable?: boolean;
  /** Ẩn mặc định */
  defaultHidden?: boolean;
  /** Cố định cột bên phải (dùng cho cột thao tác) */
  sticky?: 'right';
}

export interface SortState {
  by: string;
  order: 'asc' | 'desc';
}

interface DataTableProps<T> {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: ReactNode;

  hiddenColumns?: string[];

  sort?: SortState;
  onSortChange?: (s: SortState) => void;

  selectable?: boolean;
  selected?: string[];
  onSelectedChange?: (ids: string[]) => void;

  page: number; // 0-based
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[];

  onRowClick?: (row: T) => void;
}

/**
 * Bảng dữ liệu tái sử dụng: phân trang phía server, sắp xếp, chọn nhiều dòng,
 * ẩn/hiện cột, skeleton khi tải, trạng thái rỗng và lỗi.
 */
export default function DataTable<T>(props: DataTableProps<T>) {
  const {
    columns,
    rows,
    rowKey,
    loading,
    error,
    onRetry,
    empty,
    hiddenColumns = [],
    sort,
    onSortChange,
    selectable,
    selected = [],
    onSelectedChange,
    page,
    pageSize,
    total,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 20, 50, 100],
    onRowClick,
  } = props;

  const visible = columns.filter((c) => !hiddenColumns.includes(c.id));
  const colCount = visible.length + (selectable ? 1 : 0);
  const pageIds = rows.map(rowKey);
  const selectedOnPage = pageIds.filter((id) => selected.includes(id));
  const allOnPage = pageIds.length > 0 && selectedOnPage.length === pageIds.length;

  const togglePage = () => {
    if (!onSelectedChange) return;
    if (allOnPage) onSelectedChange(selected.filter((id) => !pageIds.includes(id)));
    else onSelectedChange([...new Set([...selected, ...pageIds])]);
  };
  const toggleRow = (id: string) => {
    if (!onSelectedChange) return;
    onSelectedChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };

  const stickySx = (c: DataColumn<T>, head = false) =>
    c.sticky === 'right'
      ? {
          position: 'sticky' as const,
          right: 0,
          zIndex: head ? 3 : 1,
          bgcolor: head ? '#f9fafb' : 'background.paper',
          boxShadow: '-6px 0 8px -8px rgba(0,0,0,0.25)',
        }
      : {};

  const showSkeleton = loading && rows.length === 0 && !error;

  return (
    <Box sx={{ position: 'relative' }}>
      {loading && rows.length > 0 && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4 }} />}
      <TableContainer>
        <Table size="small" sx={{ minWidth: 720 }}>
          <TableHead>
            <TableRow>
              {selectable && (
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={allOnPage}
                    indeterminate={selectedOnPage.length > 0 && !allOnPage}
                    onChange={togglePage}
                    inputProps={{ 'aria-label': 'Chọn tất cả trên trang' }}
                  />
                </TableCell>
              )}
              {visible.map((c) => (
                <TableCell
                  key={c.id}
                  align={c.align}
                  sx={{ width: c.width, minWidth: c.minWidth, whiteSpace: 'nowrap', ...stickySx(c, true) }}
                  sortDirection={sort && sort.by === c.sortKey ? sort.order : false}
                >
                  {c.sortKey && onSortChange ? (
                    <TableSortLabel
                      active={sort?.by === c.sortKey}
                      direction={sort && sort.by === c.sortKey ? sort.order : 'asc'}
                      onClick={() =>
                        onSortChange({
                          by: c.sortKey!,
                          order: sort && sort.by === c.sortKey && sort.order === 'asc' ? 'desc' : 'asc',
                        })
                      }
                    >
                      {c.label}
                    </TableSortLabel>
                  ) : (
                    c.label
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {showSkeleton &&
              Array.from({ length: Math.min(pageSize, 8) }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  {selectable && (
                    <TableCell padding="checkbox">
                      <Skeleton variant="rounded" width={18} height={18} sx={{ mx: 'auto' }} />
                    </TableCell>
                  )}
                  {visible.map((c) => (
                    <TableCell key={c.id}>
                      <Skeleton width={c.id === 'avatar' ? 32 : '80%'} height={c.id === 'avatar' ? 32 : 20} variant={c.id === 'avatar' ? 'circular' : 'text'} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {!loading && error && (
              <TableRow>
                <TableCell colSpan={colCount} sx={{ border: 0 }}>
                  <ErrorState message={error} onRetry={onRetry} />
                </TableCell>
              </TableRow>
            )}

            {!loading && !error && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={colCount} sx={{ border: 0 }}>
                  {empty ?? <EmptyState title="Không có dữ liệu" />}
                </TableCell>
              </TableRow>
            )}

            {!error &&
              rows.map((row, i) => {
                const id = rowKey(row);
                const isSel = selected.includes(id);
                return (
                  <TableRow
                    key={id}
                    hover
                    selected={isSel}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    sx={{ cursor: onRowClick ? 'pointer' : undefined }}
                  >
                    {selectable && (
                      <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                        <Checkbox size="small" checked={isSel} onChange={() => toggleRow(id)} inputProps={{ 'aria-label': 'Chọn dòng' }} />
                      </TableCell>
                    )}
                    {visible.map((c) => (
                      <TableCell key={c.id} align={c.align} sx={{ whiteSpace: 'nowrap', ...stickySx(c) }}>
                        {c.render(row, page * pageSize + i)}
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={total}
        page={total === 0 ? 0 : page}
        onPageChange={(_, p) => onPageChange(p)}
        rowsPerPage={pageSize}
        onRowsPerPageChange={(e) => onPageSizeChange(Number(e.target.value))}
        rowsPerPageOptions={pageSizeOptions}
        labelRowsPerPage="Số dòng"
        labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
        showFirstButton
        showLastButton
      />
    </Box>
  );
}

/** Nút tùy chỉnh cột hiển thị */
export function ColumnVisibilityButton<T>({
  columns,
  hidden,
  onChange,
  defaultHidden = [],
}: {
  columns: DataColumn<T>[];
  hidden: string[];
  onChange: (hidden: string[]) => void;
  defaultHidden?: string[];
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const hideable = columns.filter((c) => c.hideable !== false);
  return (
    <>
      <Tooltip title="Tùy chỉnh cột hiển thị">
        <Button variant="outlined" color="inherit" startIcon={<Columns3 size={17} />} onClick={(e) => setAnchor(e.currentTarget)} sx={{ borderColor: 'divider' }}>
          Cột
        </Button>
      </Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { maxHeight: 420, minWidth: 220 } } }}>
        <Typography variant="caption" color="text.secondary" sx={{ px: 2, py: 0.5, display: 'block' }}>
          Hiển thị {columns.length - hidden.length}/{columns.length} cột
        </Typography>
        {hideable.map((c) => (
          <MenuItem key={c.id} dense sx={{ py: 0 }} onClick={() => onChange(hidden.includes(c.id) ? hidden.filter((x) => x !== c.id) : [...hidden, c.id])}>
            <FormControlLabel
              control={<Checkbox size="small" checked={!hidden.includes(c.id)} />}
              label={c.label || c.id}
              sx={{ pointerEvents: 'none', m: 0 }}
              slotProps={{ typography: { fontSize: 14 } }}
            />
          </MenuItem>
        ))}
        <Divider />
        <MenuItem dense onClick={() => onChange(defaultHidden)}>
          <Typography fontSize={14} color="primary.main">
            Khôi phục mặc định
          </Typography>
        </MenuItem>
      </Menu>
    </>
  );
}
