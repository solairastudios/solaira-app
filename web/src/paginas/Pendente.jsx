import { useSessao } from '../sessao'

export default function Pendente() {
  const { perfil, sair } = useSessao()
  return (
    <div className="centro">
      <div className="entrada card" style={{ padding: 28 }}>
        <div style={{ fontSize: 22, fontWeight: 800 }}>Quase lá, {perfil?.nome?.split(' ')[0]}</div>
        <div className="sub">Seu acesso foi criado e está aguardando liberação do administrador do estúdio. Assim que for liberado, é só atualizar esta página.</div>
        <button className="btn" onClick={() => window.location.reload()}>Atualizar</button>
        <button className="btn sec" onClick={sair}>Sair</button>
      </div>
    </div>
  )
}
