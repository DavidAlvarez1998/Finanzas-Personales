'use server'

import { updateTag } from 'next/cache'
import { CACHE_TAGS, tagFor } from '@/lib/cache/tags'
import { createServerClient } from '@/lib/supabase/server'
import { getSessionForAction } from '@/lib/auth/session'
import type { Transaction } from '@/types'

export async function createTransaction(
  formData: FormData
): Promise<{ error: string } | { row: Transaction } | void> {
  const session = await getSessionForAction()
  if (!session) return { error: 'Unauthorized' }

  const id = formData.get('id') as string | null  // optional client-supplied UUID
  const date = formData.get('date') as string | null
  const type = formData.get('type') as string | null
  const amountRaw = formData.get('amount') as string | null
  const currency = (formData.get('currency') as string | null) ?? 'COP'
  const category = (formData.get('category') as string | null) || null
  const notes = (formData.get('notes') as string | null) || null
  const descriptionRaw = (formData.get('description') as string | null)?.trim() || null

  if (!date || !type || !amountRaw) {
    return { error: 'Todos los campos son obligatorios.' }
  }

  const amount = parseFloat(amountRaw)
  if (isNaN(amount) || amount <= 0) {
    return { error: 'El monto debe ser un número positivo.' }
  }

  const income = type === 'income' ? amount : null
  const expense = type === 'expense' ? amount : null
  const description = descriptionRaw ?? (category ? category.toUpperCase() : (type === 'income' ? 'INGRESO' : 'EGRESO'))

  const supabase = createServerClient()

  const insertData: Record<string, unknown> = {
    user_id: session.userId,
    date,
    description,
    income,
    expense,
    currency,
    category,
    notes,
  }

  // Accept client-supplied UUID — idempotent upsert so retries after disconnect don't duplicate
  if (id) {
    insertData.id = id
  }

  const { data, error } = await supabase
    .from('transactions')
    .upsert(insertData, { onConflict: 'id' })
    .select('*')
    .single()

  if (error) {
    return { error: `Error al guardar: ${error.message}` }
  }

  updateTag(tagFor(CACHE_TAGS.transactions, session.userId))
  return { row: data as Transaction }
}

export async function updateTransaction(
  id: string,
  formData: FormData
): Promise<{ error: string } | { row: Transaction } | void> {
  const session = await getSessionForAction()
  if (!session) return { error: 'Unauthorized' }

  const date = formData.get('date') as string | null
  const type = formData.get('type') as string | null
  const amountRaw = formData.get('amount') as string | null
  const currency = (formData.get('currency') as string | null) ?? 'COP'
  const category = (formData.get('category') as string | null) || null
  const notes = (formData.get('notes') as string | null) || null
  const descriptionRaw = (formData.get('description') as string | null)?.trim() || null

  if (!date || !type || !amountRaw) {
    return { error: 'Todos los campos son obligatorios.' }
  }

  const amount = parseFloat(amountRaw)
  if (isNaN(amount) || amount <= 0) {
    return { error: 'El monto debe ser un número positivo.' }
  }

  const income = type === 'income' ? amount : null
  const expense = type === 'expense' ? amount : null
  const description = descriptionRaw ?? (category ? category.toUpperCase() : (type === 'income' ? 'INGRESO' : 'EGRESO'))

  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('transactions')
    .update({
      date,
      description,
      income,
      expense,
      currency,
      category,
      notes,
    })
    .eq('id', id)
    .eq('user_id', session.userId) // RLS + explicit app-layer guard
    .select('*')
    .single()

  if (error) {
    return { error: `Error al actualizar: ${error.message}` }
  }

  updateTag(tagFor(CACHE_TAGS.transactions, session.userId))
  return { row: data as Transaction }
}

export async function deleteTransaction(
  id: string
): Promise<{ error: string } | void> {
  const session = await getSessionForAction()
  if (!session) return { error: 'Unauthorized' }

  const supabase = createServerClient()
  const { error } = await supabase
    .from('transactions')
    .delete()
    .eq('id', id)
    .eq('user_id', session.userId) // RLS + explicit app-layer guard

  if (error) {
    return { error: `Error al eliminar: ${error.message}` }
  }

  updateTag(tagFor(CACHE_TAGS.transactions, session.userId))
}
