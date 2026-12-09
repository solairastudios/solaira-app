import { PosCard, usePosProducao } from '../componentes/PosProducao'

export default function PosProducao() {
  const grupos = usePosProducao()
  const abertos = grupos.filter((g) => g.aberta)
  const entregues = grupos.filter((g) => !g.aberta)
  return (
    <>
      <div className="topo">
        <div><div className="sub">Captação → backup → edição → entrega ao cliente</div><h1>Pós-produção</h1></div>
      </div>
      {!grupos.length && <div className="card vazio">Nenhum evento em pós-produção.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {abertos.map((g) => <PosCard key={g.job.id} g={g} />)}
      </div>
      {!!entregues.length && <>
        <h2 className="rotulo" style={{ marginTop: 18 }}>Entregues nos últimos 7 dias</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, opacity: .75 }}>{entregues.map((g) => <PosCard key={g.job.id} g={g} />)}</div>
      </>}
      <div className="sub" style={{ marginTop: 14 }}>Toque num evento para ver todas as etapas e marcar o que foi feito. A entrega pede o link enviado ao cliente.</div>
    </>
  )
}
