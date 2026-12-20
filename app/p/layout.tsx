// Metadados da rota do perfil público (/p). O perfil viaja no
// fragmento (#...) do link, então a página em si é a mesma para todo
// mundo e não deve ser indexada — quem compartilha o link é a pessoa,
// não o buscador. O cartão de compartilhamento continua o do site,
// para o link abrir bonito onde for colado.
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: 'Perfil público',
  description:
    'Perfil compartilhado pelo Match Vagas: habilidades e trajetória de quem gerou o link, sem conta e sem servidor.',
  robots: { index: false, follow: false },
}

export default function PublicProfileLayout({
  children,
}: {
  children: ReactNode
}) {
  return children
}
