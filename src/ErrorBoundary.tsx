// Fronteira de erro da interface principal: se algo quebrar na
// renderização de uma aba, a pessoa vê uma tela de recuperação com
// "tentar de novo" em vez de uma tela branca sem saída. Os dados
// dela (perfil, currículo, candidaturas) ficam no navegador e não
// são apagados por um erro de tela — a mensagem deixa isso claro.
//
// Complementa o app/error.tsx do Next (fronteira das rotas): aqui a
// recuperação acontece sem sair da rota /app e sem perder o estado
// já carregado quando o erro é passageiro.
import { Component } from 'react'
import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface Estado {
  quebrou: boolean
}

export default class ErrorBoundary extends Component<Props, Estado> {
  state: Estado = { quebrou: false }

  // O React chama isto quando um filho lança erro na renderização:
  // marcamos o estado e mostramos a tela de recuperação abaixo.
  static getDerivedStateFromError(): Estado {
    return { quebrou: true }
  }

  componentDidCatch(erro: Error) {
    // Só o console do próprio navegador: nada é enviado para fora,
    // coerente com a promessa de privacidade do app.
    console.error('Erro de interface recuperado pela fronteira:', erro)
  }

  render() {
    if (!this.state.quebrou) return this.props.children
    return (
      <main className="app-loading" role="alert">
        <h1>Algo quebrou nesta tela</h1>
        <p>
          Seu perfil, currículo e candidaturas continuam guardados
          neste navegador — nada foi apagado. Tente de novo; se
          continuar, recarregue a página.
        </p>
        <p>
          <button
            type="button"
            onClick={() => this.setState({ quebrou: false })}
          >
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
    )
  }
}
