// Tela de recuperação quando algo quebra na renderização (convenção
// error.tsx do Next: é a fronteira de erro das rotas abaixo do layout
// raiz). Sem isto, um erro numa aba derrubava tudo para uma tela
// branca. Os dados da pessoa ficam no navegador e não são apagados
// por um erro de tela — a mensagem deixa isso claro e oferece tentar
// de novo (reset) ou recarregar a página.
'use client'

export default function ErroDaPagina({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="app-loading" role="alert">
      <h1>Algo quebrou nesta tela</h1>
      <p>
        Seu perfil, currículo e candidaturas continuam guardados neste
        navegador — nada foi apagado. Tente de novo; se continuar,
        recarregue a página.
      </p>
      <p>
        <button type="button" onClick={() => reset()}>
          Tentar de novo
        </button>{' '}
        <button type="button" onClick={() => window.location.reload()}>
          Recarregar a página
        </button>
      </p>
    </main>
  )
}
