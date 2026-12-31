// Última fronteira de erro do Next: só aparece se o próprio layout
// raiz quebrar (o app/error.tsx cobre as rotas abaixo dele). Como o
// layout não renderizou, esta tela precisa trazer o próprio
// <html>/<body> e estilo embutido mínimo, sem depender do CSS do app.
'use client'

export default function ErroGlobal({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          fontFamily: 'system-ui, sans-serif',
          margin: '2rem auto',
          maxWidth: '34rem',
          padding: '0 1rem',
          lineHeight: 1.5,
        }}
      >
        <main role="alert">
          <h1>Algo quebrou ao abrir o Match Vagas</h1>
          <p>
            Seu perfil, currículo e candidaturas continuam guardados
            neste navegador — nada foi apagado. Tente de novo; se
            continuar, recarregue a página.
          </p>
          <p>
            <button type="button" onClick={() => reset()}>
              Tentar de novo
            </button>{' '}
            <button
              type="button"
              onClick={() => window.location.reload()}
            >
              Recarregar a página
            </button>
          </p>
        </main>
      </body>
    </html>
  )
}
