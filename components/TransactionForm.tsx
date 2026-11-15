'use client'

import { useState, useEffect } from 'react'
import type { Transaction } from '@/types'
import { AmountInput } from './AmountInput'
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES } from '@/lib/constants/categories'
import { currencyLabel, currencyFlagUrl } from '@/lib/constants/currencies'
import { Select } from '@/components/ui/Select'

interface Props {
  onSave: (t: Omit<Transaction, 'id'>) => void
  onClose: () => void
  editing?: Transaction | null
  initialType?: 'income' | 'expense'
  currencies: string[]
  isPending?: boolean
  isOnline?: boolean
  className?: string
}

export function TransactionForm({ onSave, onClose, editing, initialType = 'expense', currencies, isPending, isOnline, className }: Props) {
  const [date, setDate] = useState(() => {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  })
  const [description, setDescription] = useState('')
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [type, setType] = useState<'income' | 'expense'>(initialType)
  const [amount, setAmount] = useState('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [currency, setCurrency] = useState(() => currencies[0] ?? 'COP')
  const [category, setCategory] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (editing) {
      setDate(editing.date.split('T')[0])
      setDescription(editing.description)
      setType(editing.income ? 'income' : 'expense')
      setAmount(String(editing.income ?? editing.expense ?? ''))
      setCurrency(editing.currency ?? currencies[0] ?? 'COP')
      setCategory(editing.category ?? '')
      setNotes(editing.notes ?? '')
    }
  }, [editing])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmedDescription = description.trim()
    if (!trimmedDescription) {
      setDescriptionError('La descripción es obligatoria')
      return
    }
    const num = parseFloat(amount)
    if (!date || isNaN(num) || num <= 0) {
      if (isNaN(num) || num <= 0) {
        setAmountError('El monto debe ser mayor a 0')
      }
      return
    }
    setDescriptionError(null)
    setAmountError(null)
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const ss = String(now.getSeconds()).padStart(2, '0')
    const offset = -now.getTimezoneOffset()
    const sign = offset >= 0 ? '+' : '-'
    const oh = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0')
    const om = String(Math.abs(offset) % 60).padStart(2, '0')
    const tz = `${sign}${oh}:${om}`
    const originalTime = editing?.date.includes('T') ? editing.date.split('T')[1].slice(0, 8) : null
    const datetime = `${date}T${originalTime ?? `${hh}:${mm}:${ss}${tz}`}`

    onSave({
      date: datetime,
      description: trimmedDescription.toUpperCase(),
      income: type === 'income' ? num : null,
      expense: type === 'expense' ? num : null,
      currency,
      category: category || null,
      notes: notes.trim() || null,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm px-4 pb-4 sm:pb-0 dark:bg-black/60" onClick={onClose}>
      <div className={`animate-modal w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200/60 bg-white shadow-2xl dark:border-zinc-700/50 dark:bg-zinc-900${className ? ` ${className}` : ''}`} onClick={e => e.stopPropagation()}>
        <div className="max-h-[90svh] overflow-y-auto p-4 sm:p-6 [scrollbar-gutter:stable]">
        <h2 className={`mb-5 text-base font-semibold ${type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
          {editing
            ? (type === 'income' ? 'Editar Ingreso' : 'Editar Egreso')
            : (type === 'income' ? 'Nuevo Ingreso' : 'Nuevo Egreso')}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
              Fecha
            </label>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              required
              className="w-full rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm text-zinc-950 placeholder-zinc-400 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500/30 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:placeholder-zinc-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
              Categoría
            </label>
            <Select
              value={category}
              onChange={setCategory}
              options={[
                { value: '', label: 'Sin categoría' },
                ...(type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(c => ({ value: c, label: c })),
              ]}
              accent="sky"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
              Descripción
            </label>
            <input
              type="text"
              value={description}
              onChange={e => {
                setDescription(e.target.value)
                if (descriptionError) setDescriptionError(null)
              }}
              placeholder="Ej: Salario semanal"
              aria-invalid={descriptionError ? 'true' : undefined}
              aria-describedby={descriptionError ? 'description-error' : undefined}
              className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-1 ${
                descriptionError
                  ? 'border-rose-500 bg-rose-50 text-zinc-950 placeholder-zinc-400 focus:border-rose-500 focus:ring-rose-500/30 dark:border-rose-500 dark:bg-rose-950/20 dark:text-white dark:placeholder-zinc-500'
                  : 'border-zinc-300 bg-zinc-100 text-zinc-950 placeholder-zinc-400 focus:border-sky-500 focus:ring-sky-500/30 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:placeholder-zinc-500'
              }`}
            />
            {descriptionError && (
              <p id="description-error" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                {descriptionError}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
              Notas
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Notas opcionales..."
              rows={2}
              maxLength={280}
              className="w-full resize-none rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm text-zinc-950 placeholder-zinc-400 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500/30 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:placeholder-zinc-500"
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
                Monto
              </label>
              <AmountInput
                value={amount}
                onChange={v => { setAmount(v); if (amountError) setAmountError(null) }}
                decimals={2}
                accent="sky"
                required
              />
              {amountError && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {amountError}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
                Divisa
              </label>
              <Select
                value={currency}
                onChange={setCurrency}
                options={currencies.map(c => ({ value: c, label: currencyLabel(c), icon: currencyFlagUrl(c) }))}
                accent="sky"
              />
            </div>
          </div>

          {isOnline === false && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Sin conexión — se guardará al reconectar
            </p>
          )}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-zinc-300 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100 transition-colors dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className={`flex-1 rounded-lg py-2 text-sm font-medium text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                type === 'income'
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              {isPending ? 'Guardando...' : (editing ? 'Guardar Cambios' : 'Agregar')}
            </button>
          </div>
        </form>
        </div>
      </div>
    </div>
  )
}
