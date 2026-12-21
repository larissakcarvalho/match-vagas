'use client'

// Experiência interativa da demonstração (/demo).
//
// Tudo aqui é estado em memória do React, criado do zero a cada
// entrada (createDemoState): filtrar vagas, acompanhar uma vaga de
// exemplo e mudar status de candidatura fictícia funcionam de
// verdade na tela, mas nada é salvo. Este componente não importa
// nenhum módulo de persistência do app real — sem localStorage, sem
// IndexedDB, sem leitura do perfil de quem visita — então sair da
// página descarta as alterações e os dados reais continuam
// exatamente como estavam.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  DEMO_PROFILE_NAME,
  createDemoState,
  getDemoMatches,
  getDemoStudyPlan,
  moveDemoApplication,
  trackDemoJob,
} from '../../src/demo.ts'
import type { DemoJob } from '../../src/demo.ts'
import { explainMatch } from '../../src/matchExplanation.ts'
import { getSkillLabel } from '../../src/skills.ts'
import type {
  ApplicationStatusId,
  MatchLevel,
  MatchResult,
} from '../../src/types.ts'

// Etapas do acompanhamento, com os mesmos rótulos do painel real.
// A lista é repetida aqui de propósito: importar applications.ts
// traria junto o módulo de persistência das candidaturas reais, e a
// demonstração não deve nem encostar nele.
const DEMO_STATUS_OPTIONS: { id: ApplicationStatusId; label: string }[] = [
  { id: 'saved', label: 'Para me candidatar' },
  { id: 'applied', label: 'Candidatura enviada' },
  { id: 'screening', label: 'Em análise' },
  { id: 'test', label: 'Teste' },
  { id: 'interview', label: 'Entrevista' },
  { id: 'answered', label: 'Resposta recebida' },
  { id: 'offer', label: 'Oferta' },
  { id: 'closed', label: 'Encerrada' },
]

// Filtros por faixa, na mesma ordem em que as faixas aparecem no app
// real (alta, média, baixa) mais o caso sem dados.
const LEVEL_FILTERS: { id: 'all' | MatchLevel; label: string }[] = [
  { id: 'all', label: 'Todas as vagas de exemplo' },
  { id: 'high', label: 'Alta' },
  { id: 'medium', label: 'Média' },
  { id: 'low', label: 'Baixa' },
  { id: 'unknown', label: 'Sem dados' },
]

const LEVEL_LABELS: Record<Exclude<MatchLevel, 'unknown'>, string> = {
  high: 'Alta compatibilidade',
  medium: 'Compatibilidade média',
  low: 'Baixa compatibilidade',
}

// Selo de compatibilidade da demonstração: mesmo cuidado do app real
// (símbolo + texto, nunca só cor), com o rótulo "de exemplo" junto da
// nota para ela nunca ser lida como resultado de um perfil real. Sem
// habilidades reconhecidas, diz "sem dados" em vez de inventar nota.
function DemoMatchBadge({ match }: { match: MatchResult }) {
  if (match.score === null || match.level === 'unknown') {
    return (
      <p className="demo-match demo-match-unknown">
        Sem dados para comparar com o perfil de exemplo — nenhuma nota é
        inventada.
      </p>
    )
  }

  const symbol = { high: '★', medium: '◐', low: '○' }[match.level]
  const explanation = explainMatch(match)

  return (
    <div className="demo-match-block">
      <p className={`demo-match demo-match-${match.level}`}>
        <span aria-hidden="true">{symbol} </span>
        {LEVEL_LABELS[match.level]}: {match.score}% de compatibilidade
        (exemplo)
      </p>
      {match.have.length > 0 && (
        <p className="demo-match-details">
          <strong>O perfil de exemplo tem:</strong> {match.have.join(', ')}
        </p>
      )}
      {match.missing.length > 0 && (
        <p className="demo-match-details">
          <strong>Falta no perfil de exemplo:</strong>{' '}
          {match.missing.join(', ')}
        </p>
      )}
      {explanation && (
        <details className="demo-match-explanation">
          <summary>Por que {match.score}% neste exemplo?</summary>
          <p>{explanation.summary}</p>
          {explanation.positives.length > 0 && (
            <ul>
              {explanation.positives.map((item) => (
                <li key={item}>✓ {item}</li>
              ))}
            </ul>
          )}
          {explanation.gaps.length > 0 && (
            <ul>
              {explanation.gaps.map((item) => (
                <li key={item}>○ {item}</li>
              ))}
            </ul>
          )}
        </details>
      )}
    </div>
  )
}

export function DemoExperience() {
  // Estado criado uma vez por entrada na página; sair desmonta o
  // componente e descarta tudo, sem gravar nada no navegador.
  const [demoState] = useState(createDemoState)
  const [applications, setApplications] = useState(demoState.applications)
  const [levelFilter, setLevelFilter] = useState<'all' | MatchLevel>('all')
  const [notice, setNotice] = useState('')

  const matches = useMemo(() => getDemoMatches(demoState), [demoState])
  const studyPlan = useMemo(() => getDemoStudyPlan(demoState), [demoState])
  const visibleMatches = matches.filter(
    ({ match }) => levelFilter === 'all' || match.level === levelFilter,
  )
  const highCount = matches.filter(
    ({ match }) => match.level === 'high',
  ).length
  const trackedJobIds = new Set(applications.map((item) => item.jobId))

  function handleTrack(job: DemoJob) {
    setApplications((current) => trackDemoJob(current, job))
    setNotice(
      `“${job.title}” entrou no painel de candidaturas de exemplo. Nada foi salvo no seu navegador.`,
    )
  }

  function handleStatusChange(
    applicationId: string,
    status: ApplicationStatusId,
  ) {
    setApplications((current) =>
      moveDemoApplication(current, applicationId, status),
    )
    setNotice(
      'Status da candidatura de exemplo atualizado só nesta tela. Nada foi salvo no seu navegador.',
    )
  }

  return (
    <div className="demo">
      {/* Aviso principal: precisa ser a primeira coisa lida, antes de
          qualquer número, para ninguém confundir exemplo com dado
          real — nem temer que a visita mexa nos próprios dados. */}
      <section aria-label="Aviso da demonstração" className="demo-banner">
        <p className="demo-banner-title">
          <span className="demo-badge">Modo demonstração</span> Dados
          fictícios, só para conhecer o Match Vagas
        </p>
        <p>
          Perfil, vagas, empresas e candidaturas desta página são{' '}
          <strong>exemplos inventados</strong>. As notas de compatibilidade
          são calculadas pelo mesmo motor do app real, mas sobre esse perfil
          fictício. Nada aqui é lido dos seus dados, nada é salvo no seu
          navegador e sair da página descarta qualquer alteração feita na
          demonstração.
        </p>
        <div className="site-actions">
          <Link className="site-button" href="/app">
            Usar com meus dados
          </Link>
          <Link className="site-button-secondary" href="/">
            Sair da demonstração
          </Link>
        </div>
      </section>

      <section aria-labelledby="demo-perfil" className="demo-section">
        <h2 id="demo-perfil">Perfil de exemplo</h2>
        <p className="demo-section-lead">
          No app real, este perfil nasce das habilidades que a pessoa
          confirma — digitadas, lidas do currículo no próprio navegador ou
          importadas do LinkedIn. Aqui ele já vem pronto e fictício:
        </p>
        <article className="demo-card">
          <h3>{DEMO_PROFILE_NAME}</h3>
          <p className="demo-card-meta">
            Cargos desejados de exemplo:{' '}
            {demoState.profile.desiredRoles.join(' · ')}
          </p>
          <ul aria-label="Habilidades do perfil de exemplo" className="demo-chips">
            {demoState.profile.skills.map((skill) => (
              <li key={skill}>{getSkillLabel(skill)}</li>
            ))}
          </ul>
        </article>
        <ul className="demo-stats">
          <li>
            <strong>{matches.length}</strong> vagas de exemplo
          </li>
          <li>
            <strong>{highCount}</strong> com alta compatibilidade (exemplo)
          </li>
          <li>
            <strong>{applications.length}</strong> candidaturas de exemplo
            acompanhadas
          </li>
        </ul>
      </section>

      <section aria-labelledby="demo-vagas" className="demo-section">
        <h2 id="demo-vagas">Vagas de exemplo e compatibilidade</h2>
        <p className="demo-section-lead">
          No app real, as vagas vêm de 14 fontes públicas. Nesta
          demonstração são quatro anúncios fictícios, um para cada resposta
          possível do cálculo — inclusive a vaga sem habilidades
          reconhecidas, em que o Match Vagas se recusa a inventar nota.
          Filtre por faixa e abra o “por que” de cada nota:
        </p>
        <div
          aria-label="Filtrar vagas de exemplo por compatibilidade"
          className="demo-filters"
          role="group"
        >
          {LEVEL_FILTERS.map((filter) => (
            <button
              aria-pressed={levelFilter === filter.id}
              className={
                levelFilter === filter.id
                  ? 'demo-filter demo-filter-active'
                  : 'demo-filter'
              }
              key={filter.id}
              onClick={() => setLevelFilter(filter.id)}
              type="button"
            >
              {filter.label}
            </button>
          ))}
        </div>
        <p aria-live="polite" className="demo-filter-summary">
          Mostrando {visibleMatches.length} de {matches.length} vagas de
          exemplo.
        </p>
        <div className="demo-jobs">
          {visibleMatches.map(({ job, match }) => (
            <article className="demo-card demo-job" key={job.id}>
              <p className="demo-job-topline">
                <span className="demo-badge">Exemplo fictício</span>
                <span>{job.location}</span>
              </p>
              <h3>{job.title}</h3>
              <p className="demo-card-meta">
                {job.company} · {job.modality}
              </p>
              <p className="demo-job-description">{job.description}</p>
              <DemoMatchBadge match={match} />
              <button
                className="demo-track-button"
                disabled={trackedJobIds.has(job.id)}
                onClick={() => handleTrack(job)}
                type="button"
              >
                {trackedJobIds.has(job.id)
                  ? 'Já está no painel de exemplo ✓'
                  : 'Acompanhar no painel de exemplo'}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="demo-candidaturas" className="demo-section">
        <h2 id="demo-candidaturas">Candidaturas de exemplo acompanhadas</h2>
        <p className="demo-section-lead">
          O painel real guarda etapa, próximo passo e linha do tempo de cada
          candidatura — só no navegador da pessoa. Experimente mudar um
          status: a alteração vale só nesta tela e some ao sair.
        </p>
        <p aria-live="polite" className="demo-notice" role="status">
          {notice}
        </p>
        <div className="demo-applications">
          {applications.map((application) => (
            <article className="demo-card" key={application.id}>
              <p className="demo-job-topline">
                <span className="demo-badge">Exemplo fictício</span>
                <span>{application.updatedLabel}</span>
              </p>
              <h3>{application.title}</h3>
              <p className="demo-card-meta">{application.company}</p>
              <p className="demo-next-step">
                <strong>Próximo passo:</strong> {application.nextStep}
              </p>
              <label className="demo-status-control">
                <span>Mudar status (exemplo)</span>
                <select
                  aria-label={`Mudar status de exemplo de ${application.title} na ${application.company}`}
                  onChange={(event) =>
                    handleStatusChange(
                      application.id,
                      event.target.value as ApplicationStatusId,
                    )
                  }
                  value={application.status}
                >
                  {DEMO_STATUS_OPTIONS.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </label>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="demo-estudos" className="demo-section">
        <h2 id="demo-estudos">Plano de estudos de exemplo</h2>
        <p className="demo-section-lead">
          As habilidades que mais faltam nas vagas de exemplo viram um plano
          priorizado — a mesma conta do app real, sobre os dados fictícios
          acima:
        </p>
        <ol className="demo-study-plan">
          {studyPlan.map((item) => (
            <li key={item.skillId}>
              <strong>{item.label}</strong> — falta em {item.jobCount}{' '}
              {item.jobCount === 1 ? 'vaga de exemplo' : 'vagas de exemplo'}
              {item.unlockCount > 0 &&
                `; aprender subiria a faixa de compatibilidade em ${item.unlockCount} ${
                  item.unlockCount === 1 ? 'vaga' : 'vagas'
                }`}
              .
            </li>
          ))}
        </ol>
      </section>

      <section className="site-cta-band demo-exit">
        <h2>Gostou do que viu?</h2>
        <p>
          Ao sair, tudo o que você mexeu nesta demonstração é descartado e
          seus dados reais continuam intactos — eles nem foram lidos. No app
          de verdade, você monta seu perfil e busca vagas reais nas 14
          fontes, sem conta e sem cadastro.
        </p>
        <div className="site-actions">
          <Link className="site-button" href="/app">
            Abrir o Match Vagas de verdade
          </Link>
          <Link className="site-button-secondary" href="/">
            Sair da demonstração
          </Link>
        </div>
      </section>
    </div>
  )
}
