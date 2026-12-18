'use client'

import { useState, memo, useMemo } from 'react'
import type { Debt } from '@/types'
import { AmountInput } from './AmountInput'
import { Select } from '@/components/ui/Select'
import { currencyLabel, currencyFlagUrl } from '@/lib/constants/currencies'
import { formatAmount, formatDateTime } from '@/lib/format'

interface Props {
  debts: Debt[]
  onAdd: (d: Omit<Debt, 'id'>) => void
  onUpdate: (d: Debt) => void
  onDelete: (id: string) => void
  onPayment: (debtId: string, fd: FormData) => void
  isPending: boolean
  currencies: string[]
}

function DebtSectionImpl({ debts, onAdd, onUpdate, onDelete, onPayment, isPending, currencies }: Props) {
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Debt | null>(null)
  const [description, setDescription] = useState('')
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [currency, setCurrency] = useState(() => currencies[0] ?? 'COP')
  const [dueDate, setDueDate] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [payingDebtId, setPayingDebtId] = useState<string | null>(null)
  const [payAmount, setPayAmount] = useState('')
  const [payAmountError, setPayAmountError] = useState<string | null>(null)
  const [payNote, setPayNote] = useState('')
  const [expandedDebtId, setExpandedDebtId] = useState<string | null>(null)

  // derivado de props: debts
  const debtStats = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const totalByCurrency = new Map<string, number>()
    let overdueCount = 0
    for (const d of debts) {
      const remaining = d.remaining ?? d.amount
      if (remaining <= 0) continue
      totalByCurrency.set(d.currency, (totalByCurrency.get(d.currency) ?? 0) + remaining)
      if (d.due_date) {
        const due = new Date(d.due_date + 'T00:00:00')
        if (due < today) overdueCount++
      }
    }
    return { totalByCurrency, overdueCount }
  }, [debts])

  function toggleExpand(debtId: string) {
    setExpandedDebtId(prev => (prev === debtId ? null : debtId))
  }

  function openNew() {
    setEditing(null)
    setDescription('')
    setDescriptionError(null)
    setAmount('')
    setAmountError(null)
    setCurrency(currencies[0] ?? 'COP')
    setDueDate('')
    setShowForm(true)
  }

  function openEdit(d: Debt) {
    setEditing(d)
    setDescription(d.description)
    setDescriptionError(null)
    // amount is now a number — convert to string for the input
    setAmount(String(d.amount))
    setAmountError(null)
    setCurrency(d.currency)
    setDueDate(d.due_date ?? '')
    setShowForm(true)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    let hasError = false
    if (!description.trim()) {
      setDescriptionError('La descripción es obligatoria')
      hasError = true
    }
    const parsedAmount = parseFloat(amount)
    if (!amount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setAmountError('El monto debe ser mayor a 0')
      hasError = true
    }
    if (hasError) return
    setDescriptionError(null)
    setAmountError(null)

    if (editing) {
      onUpdate({
        ...editing,
        description: description.toUpperCase(),
        amount: parsedAmount,
        currency,
        due_date: dueDate || null,
      })
    } else {
      onAdd({
        description: description.toUpperCase(),
        amount: parsedAmount,
        currency,
        due_date: dueDate || null,
      })
    }
    setShowForm(false)
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Deudas</h2>
          <p className="text-xs text-zinc-500">{debts.length} deuda{debts.length !== 1 ? 's' : ''} registrada{debts.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={openNew}
          className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-500 transition-colors"
        >
          + Nueva Deuda
        </button>
      </div>

      {/* Stats strip */}
      {debts.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs sm:text-sm">
          {[...debtStats.totalByCurrency.entries()].map(([currency, total]) => (
            <span key={currency} className="rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
              Pendiente {currency}: <span className="font-mono font-semibold">{formatAmount(total)}</span>
            </span>
          ))}
          {debtStats.overdueCount > 0 && (
            <span className="rounded-full bg-rose-100 px-3 py-1 font-medium text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
              Vencidas: <span className="font-mono font-semibold">{debtStats.overdueCount}</span>
            </span>
          )}
        </div>
      )}

      {debts.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 py-10 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-600">
          No hay deudas registradas
        </div>
      ) : (
        <div className="space-y-2">
          {debts.map(d => {
            const isExpanded = expandedDebtId === d.id
            return (
              <div
                key={d.id}
                className="rounded-xl border border-amber-300/60 bg-amber-50 dark:border-amber-900/30 dark:bg-amber-950/20 overflow-hidden"
              >
                {/* Card header — clickable to expand */}
                <div
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between cursor-pointer"
                  onClick={() => toggleExpand(d.id)}
                  role="button"
                  aria-expanded={isExpanded}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-zinc-950 dark:text-white">{d.description}</p>
                      {(() => {
                        if (!d.due_date) return null
                        const today = new Date()
                        today.setHours(0, 0, 0, 0)
                        const due = new Date(d.due_date + 'T00:00:00')
                        const remaining = d.remaining ?? d.amount
                        if (due < today && remaining > 0) {
                          return (
                            <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                              Vencida
                            </span>
                          )
                        }
                        return null
                      })()}
                    </div>
                    <span className="mt-0.5 inline-flex items-center gap-1">
                      <img src={currencyFlagUrl(d.currency)} alt={d.currency} className="h-3.5 w-3.5 rounded-sm object-cover" />
                      <span className="text-xs text-zinc-500">{d.currency}</span>
                    </span>
                    {d.due_date && (() => {
                      const today = new Date()
                      today.setHours(0, 0, 0, 0)
                      const due = new Date(d.due_date + 'T00:00:00')
                      const remaining = d.remaining ?? d.amount
                      if (due >= today || remaining === 0) {
                        const dd = String(due.getDate()).padStart(2, '0')
                        const mm = String(due.getMonth() + 1).padStart(2, '0')
                        const yyyy = due.getFullYear()
                        return (
                          <p className="text-xs text-zinc-400 dark:text-zinc-500">
                            Vence: {dd}/{mm}/{yyyy}
                          </p>
                        )
                      }
                      return null
                    })()}
                    {d.remaining != null && (
                      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-zinc-500">
                        <span>Original: <span className="font-mono">${formatAmount(d.amount)}</span></span>
                        <span>Abonado: <span className="font-mono text-emerald-600 dark:text-emerald-400">${formatAmount(d.total_paid ?? 0)}</span></span>
                        <span>Restante: <span className="font-mono text-amber-600 dark:text-amber-400">${formatAmount(d.remaining ?? d.amount)}</span></span>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-nowrap sm:justify-end">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-bold text-amber-400">
                        {formatAmount(d.amount)}
                      </span>
                      <svg
                        className={`h-4 w-4 text-zinc-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden
                      >
                        <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div className="flex gap-1">
                      <button
                        onClick={e => { e.stopPropagation(); openEdit(d) }}
                        disabled={isPending}
                        className={`rounded px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-200 hover:text-zinc-900 transition-colors dark:hover:bg-zinc-700 dark:hover:text-white ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        Editar
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); setPayingDebtId(d.id); setPayAmount(''); setPayAmountError(null); setPayNote('') }}
                        className="rounded px-2 py-1 text-xs text-zinc-500 hover:bg-emerald-100 hover:text-emerald-700 transition-colors dark:hover:bg-emerald-900/30 dark:hover:text-emerald-400"
                      >
                        + Abonar
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); setDeletingId(d.id) }}
                        disabled={isPending}
                        className={`rounded px-2 py-1 text-xs text-zinc-500 hover:bg-rose-100/80 hover:text-rose-600 transition-colors dark:hover:bg-rose-900/50 dark:hover:text-rose-400 ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                </div>

                {/* Collapsible payment panel */}
                {isExpanded && (
                  <div className="border-t border-amber-200/60 dark:border-amber-900/20 px-4 py-3 space-y-2">
                    {(d.payments?.length ?? 0) === 0 ? (
                      <p className="text-xs text-zinc-400">Sin abonos registrados.</p>
                    ) : (
                      [...d.payments!]
                        .sort((a, b) => {
                          const ta = a.created_at ? new Date(a.created_at).getTime() : 0
                          const tb = b.created_at ? new Date(b.created_at).getTime() : 0
                          return tb - ta
                        })
                        .map(p => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between rounded-lg bg-white/60 dark:bg-zinc-900/40 px-3 py-2 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                                Registrado el {p.created_at ? formatDateTime(p.created_at) : p.paid_at}
                              </span>
                              <span className="font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                                ${formatAmount(p.amount)} {d.currency}
                              </span>
                              {p.note && (
                                <span className="text-zinc-500 dark:text-zinc-400 italic truncate">
                                  {p.note}
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4 dark:bg-black/60" onClick={() => setShowForm(false)}>
          <div className="animate-modal w-full sm:max-w-md overflow-hidden rounded-t-2xl sm:rounded-2xl border border-zinc-200/60 bg-white shadow-2xl dark:border-zinc-700/50 dark:bg-zinc-900" onClick={e => e.stopPropagation()}>
            <div className="max-h-[88svh] sm:max-h-[90svh] overflow-y-auto p-4 sm:p-6 [scrollbar-gutter:stable]">
            <h3 className="mb-5 text-base font-semibold text-zinc-950 dark:text-white">
              {editing ? 'Editar Deuda' : 'Nueva Deuda'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">Descripción</label>
                <input
                  type="text"
                  value={description}
                  onChange={e => { setDescription(e.target.value); if (descriptionError) setDescriptionError(null) }}
                  placeholder="Ej: Préstamo banco"
                  className="w-full rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm text-zinc-950 placeholder-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/30 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:placeholder-zinc-500"
                />
                {descriptionError && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{descriptionError}</p>
                )}
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">Monto</label>
                  <AmountInput
                    value={amount}
                    onChange={v => { setAmount(v); if (amountError) setAmountError(null) }}
                    decimals={2}
                    accent="amber"
                    required
                  />
                  {amountError && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{amountError}</p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">Divisa</label>
                  <Select
                    value={currency}
                    onChange={setCurrency}
                    options={currencies.map(c => ({ value: c, label: currencyLabel(c), icon: currencyFlagUrl(c) }))}
                    accent="amber"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
                  Vencimiento <span className="normal-case text-zinc-400">(opcional)</span>
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm text-zinc-950 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/30 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 rounded-lg border border-zinc-300 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className={`flex-1 rounded-lg bg-amber-600 py-2 text-sm font-medium text-white hover:bg-amber-500 transition-colors ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {editing ? 'Guardar' : 'Agregar'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm dark:bg-black/60" onClick={() => setDeletingId(null)}>
          <div className="animate-modal rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl w-full max-w-xs mx-4 dark:border-zinc-700 dark:bg-zinc-900" onClick={e => e.stopPropagation()}>
            <p className="mb-4 text-sm text-zinc-700 dark:text-zinc-300">¿Eliminar esta deuda? Esta acción no se puede deshacer.</p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeletingId(null)}
                className="flex-1 rounded-lg border border-zinc-300 py-2 text-sm text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                onClick={() => { onDelete(deletingId); setDeletingId(null) }}
                disabled={isPending}
                className={`flex-1 rounded-lg bg-rose-700 py-2 text-sm font-medium text-white hover:bg-rose-600 transition-colors ${isPending ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment modal */}
      {payingDebtId && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4 dark:bg-black/60" onClick={() => setPayingDebtId(null)}>
          <div className="animate-modal w-full sm:max-w-md overflow-hidden rounded-t-2xl sm:rounded-2xl border border-zinc-300 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900" onClick={e => e.stopPropagation()}>
            <div className="max-h-[88svh] sm:max-h-[90svh] overflow-y-auto p-4 sm:p-6 [scrollbar-gutter:stable]">
            <h3 className="mb-4 text-base font-semibold text-zinc-950 dark:text-white">Registrar Pago</h3>
            <form
              onSubmit={e => {
                e.preventDefault()
                const parsedPay = parseFloat(payAmount)
                if (!payAmount || isNaN(parsedPay) || parsedPay <= 0) {
                  setPayAmountError('El monto debe ser mayor a 0')
                  return
                }
                setPayAmountError(null)
                const fd = new FormData()
                fd.set('amount', payAmount)
                fd.set('note', payNote)
                onPayment(payingDebtId, fd)
                setPayingDebtId(null)
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">Monto</label>
                <AmountInput value={payAmount} onChange={v => { setPayAmount(v); if (payAmountError) setPayAmountError(null) }} decimals={2} accent="amber" required />
                {payAmountError && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{payAmountError}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">Nota <span className="normal-case text-zinc-400">(opcional)</span></label>
                <input
                  type="text"
                  value={payNote}
                  onChange={e => setPayNote(e.target.value)}
                  placeholder="Ej: Cuota enero"
                  className="w-full rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm text-zinc-950 placeholder-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500/30 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setPayingDebtId(null)}
                  className="flex-1 rounded-lg border border-zinc-300 py-2 text-sm text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800">
                  Cancelar
                </button>
                <button type="submit"
                  className="flex-1 rounded-lg bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-500 transition-colors">
                  Registrar
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export const DebtSection = memo(DebtSectionImpl)
