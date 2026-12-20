// Alerta de vaga nova compatível: preferências e seleção das vagas novas
// que passam do limiar de match definido pela pessoa. Sem servidor nem
// conta, o aviso vive no app (badge + seção "Novas pra você"); e-mail ou
// push exigiriam backend/custo, então ficam fora por enquanto.
import type { Job, MatchResult } from './types.ts'
import { jobIdentity } from './careerTools.ts'

export interface JobAlertPreferences {
  enabled: boolean
  threshold: number
}

export const JOB_ALERT_STORAGE_KEY = 'match-vagas.job-alert.v1'
export const JOB_ALERT_THRESHOLDS = [40, 50, 60, 70, 80, 90]

export function parseJobAlertPreferences(raw: unknown): JobAlertPreferences {
  const candidate = raw as Partial<JobAlertPreferences> | null
  const threshold =
    typeof candidate?.threshold === 'number' &&
    JOB_ALERT_THRESHOLDS.includes(candidate.threshold)
      ? candidate.threshold
      : 70
  return { enabled: candidate?.enabled !== false, threshold }
}

export function loadJobAlertPreferences(): JobAlertPreferences {
  try {
    const raw = window.localStorage.getItem(JOB_ALERT_STORAGE_KEY)
    return parseJobAlertPreferences(raw ? JSON.parse(raw) : null)
  } catch {
    return parseJobAlertPreferences(null)
  }
}

export function saveJobAlertPreferences(prefs: JobAlertPreferences): void {
  try {
    window.localStorage.setItem(JOB_ALERT_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Sem armazenamento, a preferência vale só nesta sessão.
  }
}

// Vagas novas (desde a última visita) com match >= limiar, melhores antes.
// Funciona com qualquer fonte: só depende do modelo Job normalizado.
export function selectNewCompatibleJobs(
  jobs: Job[],
  matches: Map<string, MatchResult | undefined>,
  newJobIds: Set<string>,
  prefs: JobAlertPreferences,
): Job[] {
  if (!prefs.enabled) return []
  return jobs
    .filter((job) => newJobIds.has(jobIdentity(job)))
    .filter((job) => {
      const score = matches.get(job.id)?.score
      return score !== null && score !== undefined && score >= prefs.threshold
    })
    .sort(
      (a, b) =>
        (matches.get(b.id)?.score ?? 0) - (matches.get(a.id)?.score ?? 0),
    )
}
