// Lembretes de candidatura parada e estatísticas da busca.
//
// Tudo é calculado localmente a partir das candidaturas salvas. Uma
// candidatura "parada" é a que está em processo ativo (enviada ou em
// entrevista) e não é atualizada há pelo menos 7 dias; a partir de 14
// dias o destaque é mais forte. Nada é enviado para fora do navegador e
// nenhuma notificação é disparada: o aviso vive dentro do app.

import type { Application, ApplicationStatusId } from './types.ts'

export const STALE_ATTENTION_DAYS = 7
export const STALE_URGENT_DAYS = 14

const ACTIVE_STATUSES = new Set<ApplicationStatusId>(['applied', 'interview'])
const DAY_MS = 24 * 60 * 60 * 1000

function daysSince(value: string, now: Date): number | null {
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return null
  return Math.floor((now.getTime() - time) / DAY_MS)
}

// Devolve as candidaturas paradas, da mais antiga para a mais recente,
// cada uma com os dias sem atualização e o nível do lembrete.
export interface StaleApplication {
  application: Application
  days: number
  level: 'attention' | 'urgent'
}

export function getStaleApplications(
  applications: Application[] | null | undefined,
  now: Date = new Date(),
): StaleApplication[] {
  return (applications ?? [])
    .filter((application) => ACTIVE_STATUSES.has(application.status))
    .map((application) => ({
      application,
      days: daysSince(application.updatedAt, now),
    }))
    .filter(
      (item): item is { application: Application; days: number } =>
        item.days !== null && item.days >= STALE_ATTENTION_DAYS,
    )
    .map(({ application, days }) => ({
      application,
      days,
      level: (days >= STALE_URGENT_DAYS ? 'urgent' : 'attention') as
        | 'urgent'
        | 'attention',
    }))
    .sort((first, second) => second.days - first.days)
}

function weekKey(date: Date): string {
  // Segunda-feira da semana da data, em ISO (AAAA-MM-DD), em UTC para o
  // agrupamento não depender do fuso de quem roda o teste.
  const copy = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  )
  const day = copy.getUTCDay() || 7
  copy.setUTCDate(copy.getUTCDate() - (day - 1))
  return copy.toISOString().slice(0, 10)
}

// Estatísticas da busca: contagem por status, taxa de avanço e volume
// semanal. A taxa de avanço compara entrevistas+ofertas com as
// candidaturas enviadas que seguem no funil (enviada, entrevista ou
// oferta); encerradas ficam fora da base porque o app não sabe em que
// etapa o processo parou — incluir inventaria um denominador.
export interface SearchStats {
  total: number
  byStatus: Record<ApplicationStatusId, number>
  sent: number
  advanced: number
  advanceRate: number | null
  weekly: { weekStart: string; count: number }[]
}

export function getSearchStats(
  applications: Application[] | null | undefined,
  { weeks = 8 }: { weeks?: number } = {},
): SearchStats {
  const list = applications ?? []
  const byStatus: Record<ApplicationStatusId, number> = {
    saved: 0,
    applied: 0,
    screening: 0,
    test: 0,
    interview: 0,
    answered: 0,
    offer: 0,
    closed: 0,
  }
  const perWeek = new Map<string, number>()

  for (const application of list) {
    if (application.status in byStatus) byStatus[application.status] += 1
    const reference = application.appliedAt || application.createdAt
    const date = new Date(
      reference.includes('T') ? reference : `${reference}T00:00:00Z`,
    )
    if (!Number.isNaN(date.getTime())) {
      const key = weekKey(date)
      perWeek.set(key, (perWeek.get(key) ?? 0) + 1)
    }
  }

  const sent = byStatus.applied + byStatus.interview + byStatus.offer
  const advanced = byStatus.interview + byStatus.offer

  return {
    total: list.length,
    byStatus,
    sent,
    advanced,
    advanceRate: sent > 0 ? Math.round((advanced / sent) * 100) : null,
    weekly: [...perWeek.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .slice(-Math.max(0, weeks))
      .map(([weekStart, count]) => ({ weekStart, count })),
  }
}
