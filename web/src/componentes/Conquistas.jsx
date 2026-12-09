import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { dataCurta } from '../util'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const inicioMes = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1)
const iso = (d) => d.toISOString().slice(0, 10)
const noPrazo = (t) => !t.prazo || new Date(t.concluida_em) <= new Date(t.prazo)

// Metas do mês da equipe: orçamentos fechados e entregas no prazo
export function useMetas(ref = new Date()) {
  const ini = inicioMes(ref), fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 1)
  const metas = useDados(() => supabase.from('metas').select('*').eq('mes', iso(ini)), ['metas'], [iso(ini)]).dados || []
  const fechados = useDados(() => supabase.from('orcamentos').select('id').gte('aprovado_em', ini.toISOString()).lt('aprovado_em', fim.toISOString()), ['orcamentos'], [iso(ini)]).dados || []
  const entregas = useDados(() => supabase.from('tarefas').select('prazo,concluida_em').eq('categoria', 'entrega').eq('status', 'feita').gte('concluida_em', ini.toISOString()).lt('concluida_em', fim.toISOString()), ['tarefas'], [iso(ini)]).dados || []
  const alvo = (k) => metas.find((m) => m.chave === k)?.alvo
  const pct = entregas.length ? Math.round(entregas.filter(noPrazo).length / entregas.length * 100) : null
  return {
    nomeMes: MESES[ini.getMonth()], mes: iso(ini),
    itens: [
      { chave: 'orcamentos_fechados', nome: 'Orçamentos fechados', valor: fechados.length, alvo: alvo('orcamentos_fechados'), fmt: (v) => String(v) },
      { chave: 'entregas_no_prazo', nome: 'Entregas no prazo', valor: pct, alvo: alvo('entregas_no_prazo'), fmt: (v) => (v == null ? '—' : v + '%'), extra: entregas.length ? `${entregas.filter(noPrazo).length} de ${entregas.length} entregas` : 'nenhuma entrega ainda' },
    ],
  }
}

export function Metas({ grande }) {
  const { gestao } = useSessao()
  const m = useMetas()
  const [editar, setEditar] = useState(false)
  const [vals, setVals] = useState({})
  async function salvar() {
    const linhas = Object.entries(vals).filter(([, v]) => v !== '').map(([chave, v]) => ({ mes: m.mes, chave, alvo: Number(v) }))
    if (linhas.length) await supabase.from('metas').upsert(linhas)
    setEditar(false)
  }
  return (
    <div className="card" style={grande ? { borderRadius: '1.4em', padding: '1em 1.4em' } : undefined}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h2 className={grande ? '' : 'rotulo'} style={grande ? { fontSize: '1.4em' } : undefined}>Metas da equipe · {m.nomeMes}</h2>
        {gestao && !grande && !editar && <button className="link-btn sub" onClick={() => setEditar(true)}>ajustar metas</button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: grande ? '1em' : 14, marginTop: 6 }}>
        {m.itens.map((i) => {
          const p = i.alvo ? Math.min(100, Math.round(((i.valor || 0) / i.alvo) * 100)) : 0
          const bateu = i.alvo && (i.valor || 0) >= i.alvo
          return (
            <div key={i.chave}>
              <div className="sub" style={grande ? { fontSize: '.9em' } : undefined}>{i.nome}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <b style={{ fontSize: grande ? '2.2em' : 26 }}>{i.fmt(i.valor)}</b>
                {i.alvo && <span className="sub">de {i.fmt(i.alvo)}{bateu ? ' · meta batida! 🎉' : ''}</span>}
              </div>
              {i.alvo && <div style={{ height: 8, background: 'var(--soft)', borderRadius: 99, overflow: 'hidden', marginTop: 4 }}><div style={{ width: p + '%', height: '100%', background: bateu ? '#12B76A' : '#F4F2EE', borderRadius: 99 }} /></div>}
              {i.extra && <div className="sub" style={{ marginTop: 3 }}>{i.extra}</div>}
              {editar && <input type="number" min="0" placeholder={'meta: ' + (i.alvo ?? '')} value={vals[i.chave] ?? ''} onChange={(e) => setVals({ ...vals, [i.chave]: e.target.value })} style={{ marginTop: 6, width: 120 }} aria-label={'Meta de ' + i.nome} />}
            </div>
          )
        })}
      </div>
      {editar && <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 8 }}><button className="btn sec peq" onClick={() => setEditar(false)}>Cancelar</button><button className="btn peq" onClick={salvar}>Salvar metas</button></div>}
    </div>
  )
}

// Conquistas dos últimos 7 dias: orçamentos fechados e entregas (com destaque para as adiantadas)
export function useConquistas(dias = 7) {
  const desde = new Date(Date.now() - dias * 86400000).toISOString()
  const orcs = useDados(() => supabase.from('orcamentos').select('id,numero,projeto,aprovado_em,clientes(nome),resp:responsavel_id(nome)').gte('aprovado_em', desde), ['orcamentos'], [desde.slice(0, 13)]).dados || []
  const ent = useDados(() => supabase.from('tarefas').select('id,titulo,prazo,concluida_em,quem:concluida_por(nome),ent:entregue_por(nome),resp:responsavel_id(nome)').eq('categoria', 'entrega').eq('status', 'feita').gte('concluida_em', desde), ['tarefas'], [desde.slice(0, 13)]).dados || []
  const nome = (p) => p?.nome?.split(' ')[0]
  return [
    ...orcs.map((o) => ({ id: 'o' + o.id, quando: o.aprovado_em, icone: '🤝', texto: `${nome(o.resp) || 'Equipe'} fechou ${o.projeto}${o.clientes?.nome ? ' · ' + o.clientes.nome : ''}` })),
    ...ent.map((t) => {
      const d = t.prazo ? Math.floor((new Date(t.prazo) - new Date(t.concluida_em)) / 86400000) : 0
      const quem = nome(t.ent) || nome(t.quem) || nome(t.resp) || 'Equipe'
      const oque = t.titulo.replace(/^Enviar ao cliente: /, '').replace(/ · (.*)$/, ' · $1')
      return { id: 't' + t.id, quando: t.concluida_em, icone: d >= 1 ? '⚡' : '✅', texto: `${quem} entregou ${oque}${d >= 1 ? ` · ${d} dia${d > 1 ? 's' : ''} antes do prazo` : ''}` }
    }),
  ].sort((a, b) => new Date(b.quando) - new Date(a.quando))
}

export function Conquistas({ grande, limite = 5 }) {
  const lista = useConquistas()
  if (!lista.length) return null
  return (
    <div className="card" style={grande ? { borderRadius: '1.4em', padding: '1em 1.4em' } : undefined}>
      <h2 className={grande ? '' : 'rotulo'} style={grande ? { fontSize: '1.4em' } : undefined}>Conquistas da semana</h2>
      {lista.slice(0, limite).map((c) => (
        <div key={c.id} className="linha" style={{ gap: 10 }}>
          <span aria-hidden="true" style={{ fontSize: grande ? '1.3em' : 18 }}>{c.icone}</span>
          <span style={{ flex: 1 }}>{c.texto}</span>
          <span className="sub" style={{ whiteSpace: 'nowrap' }}>{dataCurta(c.quando)}</span>
        </div>
      ))}
    </div>
  )
}
