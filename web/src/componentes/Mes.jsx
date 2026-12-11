import { addDias, DIAS, hora, mesmoDia } from '../util'

// Calendário do mês inteiro: 6 semanas começando na segunda
export default function Mes({ inicio, mes, jobs = [], espacos = [], onJob, onNovo, onDia }) {
  const dias = Array.from({ length: 42 }, (_, i) => addDias(inicio, i))
  const hoje = new Date()
  const corDe = (id) => espacos.find((e) => e.id === id)?.cor || '#D9488A'
  const ordem = [1, 2, 3, 4, 5, 6, 0]
  return (
    <div className="mes">
      <div className="mes-cab">{ordem.map((d) => <span key={d}>{DIAS[d]}</span>)}</div>
      <div className="mes-grade">
        {dias.map((d) => {
          const doDia = jobs.filter((j) => mesmoDia(new Date(j.inicio), d) || (new Date(j.inicio) < d && new Date(j.fim) > d))
          const fora = d.getMonth() !== mes
          return (
            <div key={+d} className={'mes-dia' + (fora ? ' fora' : '') + (mesmoDia(d, hoje) ? ' hoje' : '')}
              onClick={(e) => { if (e.target === e.currentTarget && onNovo) { const x = new Date(d); x.setHours(9, 0, 0, 0); onNovo(x) } }}
              title={onNovo ? 'Clique num espaço vazio para agendar neste dia' : undefined}>
              <button type="button" className="mes-num" onClick={() => onDia?.(d)} title="Ver a semana deste dia">{d.getDate()}</button>
              {doDia.slice(0, 3).map((j) => {
                const pes = j.meu === false || j.tipo === 'pessoal' || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'pessoal'
                return <button type="button" key={j.id} className={'mes-ev' + (pes ? ' pes' : '')} style={pes ? undefined : { '--c': corDe(j.espaco_id), borderLeftColor: corDe(j.espaco_id) }} onClick={() => onJob?.(j)} title={`${hora(j.inicio)} · ${j.titulo}`}>
                  <span className="mes-h">{hora(j.inicio)}</span> {j.de_parceiro && !pes ? '🤝 ' : ''}{j.titulo}
                </button>
              })}
              {doDia.length > 3 && <button type="button" className="mes-mais" onClick={() => onDia?.(d)}>+{doDia.length - 3} mais</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
