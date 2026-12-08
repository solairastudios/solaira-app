import { Component } from 'react'

// Se uma tela quebrar, mostra o aviso em vez de deixar tudo preto
export default class ErroTela extends Component {
  state = { erro: null }
  static getDerivedStateFromError(erro) { return { erro } }
  componentDidCatch(erro) { console.error(erro) }
  render() {
    if (!this.state.erro) return this.props.children
    return (
      <div style={{ padding: 32, color: '#F4F2EE', fontFamily: 'Inter, sans-serif', maxWidth: 560 }}>
        <h2>Algo deu errado nesta tela</h2>
        <p style={{ color: '#A9A49B' }}>Recarregue a página. Se continuar, mande um print disto para o Henrique.</p>
        <code style={{ display: 'block', background: '#16181D', padding: 12, borderRadius: 10, fontSize: 12, whiteSpace: 'pre-wrap' }}>{String(this.state.erro?.message || this.state.erro)}</code>
        <button className="btn" style={{ marginTop: 14 }} onClick={() => location.reload()}>Recarregar</button>
      </div>
    )
  }
}
