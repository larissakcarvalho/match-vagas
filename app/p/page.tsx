'use client'

// Página pública de perfil: lê os dados do fragmento (#...) do link,
// gerados no app sem enviar nada a servidor. Sem fragmento válido,
// mostra um aviso amigável em vez de erro.
import { useSyncExternalStore } from 'react'
import {
  decodePublicProfile,
  type PublicProfile,
} from '../../src/publicProfile.ts'

export default function PublicProfilePage() {
  // O fragmento só existe no navegador: useSyncExternalStore lê no
  // cliente sem quebrar a hidratação do HTML gerado no servidor.
  const encoded = useSyncExternalStore(
    () => () => {},
    () => window.location.hash.replace(/^#/, ''),
    () => '',
  )
  const profile: PublicProfile | null =
    encoded === '' && typeof window === 'undefined'
      ? null
      : decodePublicProfile(encoded)

  if (!profile) {
    return (
      <main className="public-profile"><div className="public-profile-card-page"><p>Carregando perfil…</p></div>
      </main>
    )
  }

  if (!profile.name && profile.skills.length === 0) {
    return (
      <main className="public-profile">
        <div className="public-profile-card-page">
        <h1>Perfil não encontrado</h1>
        <p>
          Este link de perfil está vazio ou foi alterado. Peça um link novo
          para a pessoa.
        </p>
        </div>
      </main>
    )
  }

  return (
    <main className="public-profile">
      <article className="public-profile-card-page">
      <p className="public-profile-eyebrow">Perfil público · Match Vagas</p>
      <h1 className="public-profile-name">{profile.name || 'Profissional'}</h1>
      {profile.headline && (
        <p className="public-profile-headline">{profile.headline}</p>
      )}
      {profile.skills.length > 0 && (
        <section aria-labelledby="habilidades">
          <h2 id="habilidades">Habilidades</h2>
          <ul className="public-profile-skills">
            {profile.skills.map((skill) => (
              <li key={skill}>{skill}</li>
            ))}
          </ul>
        </section>
      )}
      {profile.links.length > 0 && (
        <section aria-labelledby="links">
          <h2 id="links">Links</h2>
          <ul className="public-profile-links">
            {profile.links.map((link) => (
              <li key={link.url}>
                <a href={link.url} rel="noopener noreferrer" target="_blank">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      </article>
    </main>
  )
}
