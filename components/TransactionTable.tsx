'use client'

import { useState, useMemo, useEffect, memo, useDeferredValue } from 'react'
import type { Transaction } from '@/types'
import { Select } from '@/components/ui/Select'
import { formatAmount } from '@/lib/format'
function CurrencyFlag({ code, className }: { code: string; className?: string }) {
  return (
    <img
      src={`https://flagcdn.com/20x15/${code.slice(0, 2).toLowerCase()}.png`}
      alt={code}
      width={16}
      height={12}
      className={`shrink-0 rounded-sm object-cover ${className ?? ''}`}
    />
  )
}

interface Props {
  transactions: Transaction[]
  onEdit: (t: Transaction) => void
  onDelete: (id: string) => void
  isPending: boolean
}

const MONTHS = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre',
]

const PAGE_SIZE = 10

function fmtSigned(income: number | null, expense: number | null) {
  if (income) return { label: `+${formatAmount(income)}`, positive: true }
  if (expense) return { label: `-${formatAmount(expense)}`, positive: false }
  return { label: '—', positive: null }
}

function parseDate(dateStr: string): Date {
  return dateStr.includes('T') ? new Date(dateStr) : new Date(dateStr + 'T00:00:00')
}

function parseMonth(dateStr: string) {
  const d = parseDate(dateStr)
  return { month: d.getMonth(), year: d.getFullYear() }
}

function fmtDate(dateStr: string) {
  return parseDate(dateStr).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function fmtTime(dateStr: string): string | null {
  if (!dateStr.includes('T')) return null
  return parseDate(dateStr).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
}

async function exportToXLSX(rows: Transaction[], month: string, year: number) {
  const { utils, write } = await import('xlsx')
  // Column order: Fecha(0) Descripción(1) Categoría(2) Notas(3) Ingreso(4) Egreso(5) Divisa(6)
  // Ingreso/Egreso use null (not '') so SheetJS produces numeric cells and numFmt applies.
  const data = rows.map(t => {
    const time = fmtTime(t.date)
    return {
      Fecha: fmtDate(t.date) + (time ? ` ${time}` : ''),
      Descripción: t.description,
      Categoría: t.category ?? null,
      Notas: t.notes ?? null,
      Ingreso: t.income ?? null,
      Egreso: t.expense ?? null,
      Divisa: t.currency ?? 'COP',
    }
  })
  const ws = utils.json_to_sheet(data)

  // ── Post-processing: bold headers, alternating fill, numFmt, freeze, auto-width ──
  const range = utils.decode_range(ws['!ref']!)
  const wchMins = [18, 32, 20, 36, 14, 14, 8]

  // Compute auto-widths from data
  const headers = ['Fecha', 'Descripción', 'Categoría', 'Notas', 'Ingreso', 'Egreso', 'Divisa']
  const colWidths = headers.map((h, ci) => {
    const maxData = data.reduce((max, row) => {
      const val = Object.values(row)[ci]
      return Math.max(max, String(val ?? '').length)
    }, 0)
    return Math.max(wchMins[ci], Math.max(h.length, maxData) + 2)
  })
  ws['!cols'] = colWidths.map(wch => ({ wch }))

  // Freeze header row
  ws['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' }

  for (let C = range.s.c; C <= range.e.c; C++) {
    // Bold header row
    const hAddr = utils.encode_cell({ r: 0, c: C })
    if (ws[hAddr]) ws[hAddr].s = { font: { bold: true } }

    // Data rows: alternating fill + numFmt for amount columns
    for (let R = range.s.r + 1; R <= range.e.r; R++) {
      const addr = utils.encode_cell({ r: R, c: C })
      if (!ws[addr]) continue
      const style: Record<string, unknown> = {}
      // Even data rows (1, 3, 5...) → R values 2, 4, 6... → R % 2 === 0
      if (R % 2 === 0) {
        style.fill = { patternType: 'solid', fgColor: { rgb: 'F4F4F5' } }
      }
      // Columns 4 (Ingreso) and 5 (Egreso) — apply numFmt to numeric cells only
      if ((C === 4 || C === 5) && typeof ws[addr].v === 'number') {
        style.numFmt = '#,##0.00'
      }
      if (Object.keys(style).length) ws[addr].s = style
    }
  }

  const wb = utils.book_new()
  utils.book_append_sheet(wb, ws, 'Registros')
  const buf = write(wb, { type: 'array', bookType: 'xlsx', cellStyles: true })
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `registros-${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

function TransactionTableImpl({ transactions, onEdit, onDelete, isPending }: Props) {
  const [filterMonth, setFilterMonth] = useState(0)
  const [filterYear, setFilterYear] = useState(new Date().getFullYear())
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const deferredSearch = useDeferredValue(searchQuery)
  const [page, setPage] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const [filterCategory, setFilterCategory] = useState('')

  useEffect(() => {
    const now = new Date()
    setFilterMonth(now.getMonth())
    setFilterYear(now.getFullYear())
  }, [])

  const years = useMemo(() => {
    const set = new Set(transactions.map(t => parseMonth(t.date).year))
    set.add(new Date().getFullYear())
    return Array.from(set).sort((a, b) => b - a)
  }, [transactions])

  const categories = useMemo(() => {
    const unique = [...new Set(transactions.map(t => t.category).filter((c): c is string => Boolean(c)))]
    return unique.sort((a, b) => a.localeCompare(b))
  }, [transactions])

  const filtered = useMemo(() =>
    transactions
      .filter(t => {
        const { month, year } = parseMonth(t.date)
        const matchesDate = showAll || (month === filterMonth && year === filterYear)
        const matchesSearch = !deferredSearch || t.description.toLowerCase().includes(deferredSearch.toLowerCase())
        const matchesCategory = !filterCategory || t.category === filterCategory
        return matchesDate && matchesSearch && matchesCategory
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [transactions, filterMonth, filterYear, deferredSearch, showAll, filterCategory]
  )

  // Reset page when filters change
  useEffect(() => {
    setPage(0)
  }, [filterMonth, filterYear, searchQuery, showAll, filterCategory])

  const paginated = showAll ? filtered : filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  const currencyTotals = useMemo(() => {
    const map = new Map<string, { income: number; expense: number }>()
    for (const t of filtered) {
      const c = t.currency ?? 'COP'
      const entry = map.get(c) ?? { income: 0, expense: 0 }
      entry.income += t.income ?? 0
      entry.expense += t.expense ?? 0
      map.set(c, entry)
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [filtered])

  function confirmDelete(id: string) {
    setDeletingId(id)
  }

  function executeDelete() {
    if (deletingId) {
      onDelete(deletingId)
      setDeletingId(null)
    }
  }

  const showPagination = !showAll && filtered.length > PAGE_SIZE
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)

  return (
    <div>
      {/* Filter bar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {!showAll && (
          <>
            <Select
              value={String(filterMonth)}
              onChange={v => setFilterMonth(Number(v))}
              options={MONTHS.map((m, i) => ({ value: String(i), label: m }))}
              accent="sky"
            />
            <Select
              value={String(filterYear)}
              onChange={v => setFilterYear(Number(v))}
              options={years.map(y => ({ value: String(y), label: String(y) }))}
              accent="sky"
            />
          </>
        )}

        <input
          type="text"
          placeholder="Buscar..."
          value={searchQuery}
          onChange={e => { setSearchQuery(e.target.value); setPage(0) }}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-950 placeholder-zinc-400 focus:border-sky-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:placeholder-zinc-500"
        />

        {categories.length > 0 && (
          <Select
            value={filterCategory}
            onChange={v => setFilterCategory(v)}
            options={[
              { value: '', label: 'Todas las categorías' },
              ...categories.map(c => ({ value: c, label: c })),
            ]}
            accent="sky"
          />
        )}

        <button
          onClick={() => exportToXLSX(filtered, MONTHS[filterMonth], filterYear)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
        >
          Exportar Excel
        </button>

        <button
          onClick={() => setShowAll(v => !v)}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
        >
          {showAll ? 'Ver por mes' : 'Ver todo'}
        </button>

        <span className="ml-auto text-xs text-zinc-500">
          {filtered.length} registro{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Table — desktop only */}
      <div className="hidden sm:block">
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50/80 dark:border-zinc-800 dark:bg-zinc-900/80">
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-500">Fecha</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-500">Descripción</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-zinc-500">Categoría</th>
              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-zinc-500">Monto</th>
              <th className="px-4 py-3 text-center text-xs font-semibold uppercase tracking-wider text-zinc-500">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-zinc-600">
                  {searchQuery
                    ? 'No hay registros que coincidan con la búsqueda'
                    : `No hay registros para ${MONTHS[filterMonth]} ${filterYear}`}
                </td>
              </tr>
            ) : (
              paginated.map(t => (
                <tr key={t.id} className="bg-transparent hover:bg-zinc-100 transition-colors dark:bg-zinc-900/40 dark:hover:bg-zinc-800/40">
                  <td className="px-4 py-3 whitespace-nowrap dark:text-zinc-400">
                    <span className="text-zinc-600 dark:text-zinc-400">{fmtDate(t.date)}</span>
                    {fmtTime(t.date) && (
                      <span className="ml-1.5 text-[10px] text-zinc-400 dark:text-zinc-600">{fmtTime(t.date)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-950 font-medium dark:text-white">
                    <div>{t.description}</div>
                    {t.notes && (
                      <p className="text-xs text-zinc-400 dark:text-zinc-500 truncate">{t.notes}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-500 dark:text-zinc-500">{t.category || '—'}</td>
                  <td className={`px-4 py-3 font-mono font-medium ${
                    t.income ? 'text-emerald-400' : 'text-rose-400'
                  }`}>
                    <div className="grid grid-cols-[1fr_auto] items-center gap-2">
                      <span className="text-right font-mono tabular-nums">
                        {(() => { const s = fmtSigned(t.income, t.expense); return s.label })()}
                      </span>
                      <span className="flex items-center gap-1 font-sans text-xs font-normal text-zinc-500 w-14">
                        <CurrencyFlag code={t.currency ?? 'COP'} />
                        <span>{t.currency ?? 'COP'}</span>
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center gap-1">
                      <button
                        onClick={() => onEdit(t)}
                        disabled={isPending}
                        title="Editar"
                        className={`rounded-md p-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-900 transition-colors dark:hover:bg-zinc-700 dark:hover:text-white ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                        </svg>
                      </button>
                      <button
                        onClick={() => confirmDelete(t.id)}
                        disabled={isPending}
                        title="Eliminar"
                        className={`rounded-md p-1.5 text-zinc-400 hover:bg-rose-100/80 hover:text-rose-600 transition-colors dark:hover:bg-rose-900/50 dark:hover:text-rose-400 ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900">
                <td colSpan={3} className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  {showAll ? 'Total general' : 'Total del mes'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-bold">
                  <div className="flex flex-col items-end gap-0.5">
                    {currencyTotals.map(([currency, { income, expense }]) => {
                      const balance = income - expense
                      const bothExist = income > 0 && expense > 0
                      return (
                        <div key={currency} className="flex items-center gap-1.5 text-sm">
                          {income > 0 && <span className="text-emerald-400">+{formatAmount(income)}</span>}
                          {bothExist && <span className="text-zinc-500">·</span>}
                          {expense > 0 && <span className="text-rose-400">-{formatAmount(expense)}</span>}
                          {bothExist && <span className="text-zinc-500">·</span>}
                          {bothExist && (
                            <span className={balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                              {balance >= 0 ? '+' : ''}{formatAmount(balance)}
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-xs font-normal text-zinc-500">
                            <CurrencyFlag code={currency} />
                            <span>{currency}</span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      </div>

      {/* Mobile card list */}
      <div className="block sm:hidden space-y-3">
        {paginated.length === 0 ? (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {searchQuery
                ? 'No hay registros que coincidan con la búsqueda'
                : `No hay registros para ${MONTHS[filterMonth]} ${filterYear}`}
            </p>
            {!searchQuery && filtered.length === 0 && (
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
                Agregá tu primera transacción con el botón + Ingreso o + Egreso.
              </p>
            )}
          </div>
        ) : (
          paginated.map(t => (
            <div key={t.id} className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-zinc-500">
                    {fmtDate(t.date)}{fmtTime(t.date) && <span className="ml-1 text-zinc-400">{fmtTime(t.date)}</span>}
                  </p>
                  <p className="text-sm font-medium text-zinc-950 break-words dark:text-white">{t.description}</p>
                  {t.notes && (
                    <p className="text-xs text-zinc-400 dark:text-zinc-500 break-words">{t.notes}</p>
                  )}
                  {t.category && <span className="inline-block rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-500 dark:bg-zinc-800">{t.category}</span>}
                </div>
                <div className="shrink-0 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className={`font-mono text-sm font-bold tabular-nums ${t.income ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {t.income ? `+${formatAmount(t.income)}` : `-${formatAmount(t.expense ?? 0)}`}
                    </span>
                    <CurrencyFlag code={t.currency ?? 'COP'} />
                  </div>
                </div>
              </div>
              <div className="mt-2 flex justify-end gap-1 border-t border-zinc-200 pt-2 dark:border-zinc-800">
                <button
                  onClick={() => onEdit(t)}
                  disabled={isPending}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-900 transition-colors dark:hover:bg-zinc-700 dark:hover:text-white ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                  </svg>
                  <span className="text-xs">Editar</span>
                </button>
                <button
                  onClick={() => confirmDelete(t.id)}
                  disabled={isPending}
                  className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-zinc-400 hover:bg-rose-100/80 hover:text-rose-600 transition-colors dark:hover:bg-rose-900/50 dark:hover:text-rose-400 ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                  </svg>
                  <span className="text-xs">Eliminar</span>
                </button>
              </div>
            </div>
          ))
        )}
        {filtered.length > 0 && (
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900">
            <div className="flex flex-wrap items-start justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
              <span>{showAll ? 'Total general' : 'Total del mes'}</span>
              <div className="flex min-w-0 flex-col items-end gap-0.5 font-mono">
                {currencyTotals.map(([currency, { income, expense }]) => {
                  const balance = income - expense
                  const bothExist = income > 0 && expense > 0
                  return (
                    <div key={currency} className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 text-sm">
                      {income > 0 && <span className="text-emerald-400">+{formatAmount(income)}</span>}
                      {bothExist && <span className="text-zinc-500">·</span>}
                      {expense > 0 && <span className="text-rose-400">-{formatAmount(expense)}</span>}
                      {bothExist && <span className="text-zinc-500">·</span>}
                      {bothExist && (
                        <span className={balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {balance >= 0 ? '+' : ''}{formatAmount(balance)}
                        </span>
                      )}
                      <span className="flex items-center gap-1 text-xs font-normal text-zinc-500">
                        <CurrencyFlag code={currency} />
                        <span>{currency}</span>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pagination controls */}
      {showPagination && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <button
            onClick={() => setPage(p => Math.max(0, p - 1))}
            disabled={page === 0}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
          >
            ← Anterior
          </button>
          <span className="text-xs text-zinc-500">
            Página {page + 1} de {totalPages}
          </span>
          <button
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
          >
            Siguiente →
          </button>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm dark:bg-black/60">
          <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl w-full max-w-xs mx-4 dark:border-zinc-700 dark:bg-zinc-900">
            <p className="mb-4 text-sm text-zinc-700 dark:text-zinc-300">¿Eliminar este registro? Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-lg border border-zinc-300 py-2 text-sm text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                onClick={executeDelete}
                disabled={isPending}
                className={`flex-1 rounded-lg bg-rose-700 py-2 text-sm font-medium text-white hover:bg-rose-600 transition-colors ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export const TransactionTable = memo(TransactionTableImpl)
