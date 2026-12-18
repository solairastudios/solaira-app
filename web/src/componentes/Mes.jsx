import { useEffect, useRef } from 'react'
import { addDias, DIAS, hora, MESES, mesmoDia } from '../util'

// Calendário do mês inteiro: 6 semanas começando na segunda
const montou = (j) => j.montagem_inicio && new Date(j.montagem_inicio) < new Date(j.inicio)
const PESO = { 1: 1, 2: 1.7, 3: 2.3 } // quanto a coluna alarga quando o dia tem eventos no mesmo horário

// Eventos que começam no mesmo horário ficam lado a lado, até dois por linha
function emLinhas(doDia) {
  const linhas = []
  for (const j of doDia) {
    const k = j.especial ? 'x' + j.id : hora(j.inicio)
    const ult = linhas[linhas.length - 1]
    if (ult && ult.k === k && ult.itens.length < 3) ult.itens.push(j)
    else linhas.push({ k, itens: [j] })
  }
  return linhas
}

// Celular: calendário em quadradinhos (domingo a sábado), um mês embaixo do outro, rolando só na vertical.
// Cada dia mostra tarjas coloridas com a hora e o começo do nome; tocar no dia abre o detalhe por inteiro.
function MesVertical({ inicio, total, jobs, espacos, onJob, onNovo, onDia, onMais, limite }) {
  const fimLimite = limite ? new Date(limite + 'T23:59:59') : null
  const hoje = new Date()
  const corDe = (id) => espacos.find((e) => e.id === id)?.cor || '#D9488A'
  const fim = useRef(null)
  useEffect(() => {
    if (!onMais || !fim.current || !('IntersectionObserver' in window)) return
    const o = new IntersectionObserver((es) => { if (es[0].isIntersecting) onMais() }, { rootMargin: '600px' })
    o.observe(fim.current)
    return () => o.disconnect()
  }, [onMais, total])
  const ini0 = new Date(inicio); ini0.setHours(0, 0, 0, 0)
  const ultimo = addDias(ini0, total - 1)
  const meses = []
  for (let a = new Date(ini0.getFullYear(), ini0.getMonth(), 1); a <= ultimo; a = new Date(a.getFullYear(), a.getMonth() + 1, 1)) meses.push(a)
  return (
    <div className="mes-g">
      {meses.map((m) => {
        const dm = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate()
        const cels = [...Array(m.getDay()).fill(null), ...Array.from({ length: dm }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1))]
        while (cels.length % 7) cels.push(null)
        // semanas inteiras que já passaram não aparecem (o calendário começa na semana de hoje)
        for (let k = 0; k < cels.length; k += 7) if (cels.slice(k, k + 7).every((x) => !x || x < ini0)) { cels.splice(k, 7); k -= 7 }
        return (
          <div key={+m}>
            <div className="mes-g-mes">{MESES[m.getMonth()]} de {m.getFullYear()}</div>
            <div className="mes-g-dow">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x, i) => <span key={i}>{x}</span>)}</div>
            <div className="mes-g-grade">
              {cels.map((d, i) => {
                if (!d || d < ini0 || d > ultimo) return <div key={i} className="mes-g-dia nada" />
                const doDia = jobs.filter((j) => mesmoDia(new Date(j.inicio), d) || (new Date(j.inicio) < d && new Date(j.fim) > d)).sort((x, y) => new Date(x.inicio) - new Date(y.inicio))
                const bloq = fimLimite && d > fimLimite
                const mostra = doDia.slice(0, 2)
                const sobra = doDia.length - mostra.length
                return (
                  <button type="button" key={i} className={'mes-g-dia' + (mesmoDia(d, hoje) ? ' hoje' : '') + (bloq ? ' bloq' : '')} onClick={() => onDia?.(d)} aria-label={`Ver o dia ${d.getDate()}, ${doDia.length} compromisso(s)`}>
                    <span className="mg-n">{d.getDate()}</span>
                    {mostra.map((j) => {
                      if (j.especial) return <span key={j.id} className={'mg-ev ' + j.especial}>{j.especial === 'fim' ? 'Fim' : 'Último'}</span>
                      const pes = j.meu === false || j.tipo === 'pessoal' || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'pessoal'
                      return <span key={j.id} className={'mg-ev' + (pes ? ' pes' : '')} style={pes ? undefined : { borderLeftColor: corDe(j.espaco_id) }}>{hora(j.inicio).replace(':00', 'h')} {j.titulo}</span>
                    })}
                    {sobra > 0 && <span className="mg-mais">+{sobra}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      <div ref={fim} style={{ height: 1 }} />
    </div>
  )
}

export default function Mes({ vertical, total = 42, onMais, inicio, mes, jobs = [], espacos = [], onJob, onNovo, onDia, limite }) {
  if (vertical) return <MesVertical inicio={inicio} total={total} jobs={jobs} espacos={espacos} onJob={onJob} onNovo={onNovo} onDia={onDia} onMais={onMais} limite={limite} />
  const fimLimite = limite ? new Date(limite + 'T23:59:59') : null
  const dias = Array.from({ length: 42 }, (_, i) => addDias(inicio, i))
  const hoje = new Date()
  const corDe = (id) => espacos.find((e) => e.id === id)?.cor || '#D9488A'
  const nomeDe = (id) => espacos.find((e) => e.id === id)?.nome || ''
  const ordem = Array.from({ length: 7 }, (_, i) => (inicio.getDay() + i) % 7) // começa no dia da semana de `inicio` (segunda no desktop, hoje no celular)

  // Monta os dias antes, para saber qual coluna precisa de mais largura
  const porDia = dias.map((d) => {
    const doDia = jobs.filter((j) => mesmoDia(new Date(j.inicio), d) || (new Date(j.inicio) < d && new Date(j.fim) > d))
    const linhas = emLinhas(doDia)
    return { d, linhas, lado: Math.max(1, ...linhas.map((l) => l.itens.length)) }
  })
  // a coluna fica tão larga quanto o dia mais cheio dela no mês, para o nome caber
  const grade = Array.from({ length: 7 }, (_, c) => PESO[Math.min(3, Math.max(1, ...porDia.filter((_, i) => i % 7 === c).map((x) => x.lado)))] + 'fr').join(' ')

  return (
    <div className="mes">
      <div className="mes-cab" style={{ gridTemplateColumns: grade }}>{ordem.map((d) => <span key={d}>{DIAS[d]}</span>)}</div>
      <div className="mes-grade" style={{ gridTemplateColumns: grade }}>
        {porDia.map(({ d, linhas }) => {
          const fora = mes != null && d.getMonth() !== mes
          const bloq = fimLimite && d > fimLimite
          const doDia = linhas.flatMap((l) => l.itens)
          const mostra = linhas.slice(0, 3)
          const sobra = doDia.length - mostra.reduce((s, l) => s + l.itens.length, 0)
          return (
            <div key={+d} className={'mes-dia' + (fora ? ' fora' : '') + (mesmoDia(d, hoje) ? ' hoje' : '') + (bloq ? ' bloq' : '')}
              onClick={(e) => { if (e.target === e.currentTarget && onNovo && !bloq) { const x = new Date(d); x.setHours(9, 0, 0, 0); onNovo(x) } }}
              title={bloq ? 'Fora do período da parceria' : onNovo ? 'Clique num espaço vazio para agendar neste dia' : undefined}>
              <button type="button" className="mes-num" onClick={() => onDia?.(d)} title="Ver tudo deste dia">{d.getDate()}</button>
              {mostra.map((linha, i) => <div key={i} className="mes-linha">
                {linha.itens.map((j) => {
                  if (j.especial) return <button type="button" key={j.id} className={'mes-marco ' + j.especial} onClick={() => onJob?.(j)}>
                    <span className="mm-longo">{j.especial === 'fim' ? 'Fim da parceria · retire seus equipamentos' : 'Último dia para agendar'}</span>
                    <span className="mm-curto">{j.especial === 'fim' ? 'Fim' : 'Último'}</span>
                  </button>
                  const pes = j.meu === false || j.tipo === 'pessoal' || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'pessoal'
                  const so = linha.itens.length === 1
                  const trio = linha.itens.length === 3
                  const onde = j.local_externo || nomeDe(j.espaco_id)
                  return <button type="button" key={j.id} className={'mes-ev' + (pes ? ' pes' : '') + (so ? '' : trio ? ' trio' : ' duplo')}
                    style={pes ? undefined : { '--c': corDe(j.espaco_id), borderLeftColor: corDe(j.espaco_id) }}
                    onClick={() => onJob?.(j)}
                    title={montou(j) ? `Sala bloqueada desde ${hora(j.montagem_inicio)} (montagem) · evento ${hora(j.inicio)}–${hora(j.fim)} · ${j.titulo}` : `${hora(j.inicio)}–${hora(j.fim)} · ${j.titulo}${onde ? ' · ' + onde : ''}`}>
                    <span className="mes-h">{montou(j) && !pes ? `${hora(j.montagem_inicio)}–${hora(j.fim)}` : `${hora(j.inicio)}–${hora(j.fim)}`}</span>
                    <span className="mes-t">{j.de_parceiro && !pes ? 'Parceiro · ' : ''}{j.titulo}</span>
                    {so && onde && <span className="mes-onde">{onde}</span>}
                  </button>
                })}
              </div>)}
              {sobra > 0 && <button type="button" className="mes-mais" onClick={() => onDia?.(d)}>+{sobra} mais</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
