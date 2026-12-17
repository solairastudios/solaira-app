import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { DIAS, MESES, dataCurta, hora } from '../util'
import { brl } from './Fornecedores'

const INI = 9, FIM = 17 // horário de serviço
const VALOR = 150

// Alguma parte do período cai fora de segunda a sexta, 9h–17h?
function foraDoExpediente(ini, fim) {
  const a = new Date(ini), b = new Date(fim)
  for (let d = new Date(a.getFullYear(), a.getMonth(), a.getDate()); d < b; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const dow = d.getDay()
    if (dow === 0 || dow === 6) return true
    const abre = new Date(d.getFullYear(), d.getMonth(), d.getDate(), INI), fecha = new Date(d.getFullYear(), d.getMonth(), d.getDate(), FIM)
    const de = a > d ? a : d, ate = b < new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) ? b : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    if (de < abre || ate > fecha) return true
  }
  return false
}

// Adicional por evento externo fora do horário de serviço: lista para conferir e enviar. Só gestão.
export default function Adicionais() {
  const { perfil } = useSessao()
  const hoje = new Date()
  const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
  const [pessoaId, setPessoaId] = useState('')
  const [todos, setTodos] = useState(false)
  const [destino, setDestino] = useState('')
  const [msg, setMsg] = useState('')
  const ini = mes, fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 1)
  const perfis = useDados(() => supabase.from('perfis').select('id,nome,papel').in('papel', ['equipe', 'financeiro', 'admin']).order('nome'), ['perfis']).dados || []
  const espacos = useDados(() => supabase.from('espacos').select('id,tipo'), ['espacos']).dados || []
  const pessoa = pessoaId || perfis.find((p) => /^summer/i.test(p.nome))?.id || ''
  const jobs = useDados(() => supabase.from('jobs').select('id,titulo,tipo,status,inicio,fim,montagem_inicio,espaco_id,equipe_toda,job_equipe(perfil_id)')
    .neq('status', 'cancelado').neq('tipo', 'pessoal').gte('fim', ini.toISOString()).lt('inicio', fim.toISOString()).order('inicio'), ['jobs'], [ini.getTime()]).dados || []
  const reg = useDados(() => pessoa ? supabase.from('adicionais').select('*').eq('perfil_id', pessoa) : Promise.resolve({ data: [] }), ['adicionais'], [pessoa])
  const salvos = Object.fromEntries((reg.dados || []).map((r) => [r.job_id, r]))
  const externo = (j) => j.tipo === 'evento_externo' || /teatro/i.test(j.titulo) || espacos.find((e) => e.id === j.espaco_id)?.tipo === 'externo'

  const linhas = jobs.filter((j) => externo(j) && (j.equipe_toda || (j.job_equipe || []).some((e) => e.perfil_id === pessoa)))
    .map((j) => {
      const fora = foraDoExpediente(j.montagem_inicio && new Date(j.montagem_inicio) < new Date(j.inicio) ? j.montagem_inicio : j.inicio, j.fim)
      const r = salvos[j.id]
      return { j, fora, incluido: r ? r.incluido : fora, valor: r ? Number(r.valor) : VALOR, conf: r?.conferido_por || [] }
    })
  const visiveis = linhas.filter((l) => todos || l.fora || salvos[l.j.id])
  const incluidas = linhas.filter((l) => l.incluido)
  const total = incluidas.reduce((t, l) => t + l.valor, 0)
  const nomes = Object.fromEntries(perfis.map((p) => [p.id, p.nome.split(' ')[0]]))

  async function salvar(l, mudanca) {
    const novo = { job_id: l.j.id, perfil_id: pessoa, valor: l.valor, incluido: l.incluido, conferido_por: l.conf, atualizado_em: new Date().toISOString(), ...mudanca }
    const { error } = await supabase.from('adicionais').upsert(novo, { onConflict: 'job_id,perfil_id' })
    if (error) setMsg('Não salvou: ' + error.message); else { setMsg(''); reg.recarregar() }
  }
  const conferir = (l) => salvar(l, { conferido_por: l.conf.includes(perfil.id) ? l.conf.filter((x) => x !== perfil.id) : [...l.conf, perfil.id] })
  const meusConferidos = incluidas.filter((l) => l.conf.includes(perfil.id)).length

  async function enviar() {
    if (!destino) return setMsg('Escolha para quem enviar a conferência.')
    const nomeMes = `${MESES[mes.getMonth()]} de ${mes.getFullYear()}`
    const texto = incluidas.map((l) => `• ${dataCurta(l.j.inicio)} · ${l.j.titulo} (${hora(l.j.montagem_inicio || l.j.inicio)}–${hora(l.j.fim)}) · ${brl(l.valor)}`).join('\n')
    const { error } = await supabase.from('tarefas').insert({ titulo: `Conferir adicionais de ${nomeMes} · ${nomes[pessoa] || ''}`, descricao: `${incluidas.length} evento(s) externo(s) fora do horário de serviço. Total ${brl(total)}.\n${texto}\n\nAbra Adicionais, escolha o mês e a pessoa, e marque "Conferi" em cada linha.`, categoria: 'geral', responsavel_id: destino, prioridade: 2 })
    setMsg(error ? 'Não enviou: ' + error.message : `Enviado para ${nomes[destino]}: virou uma tarefa para conferir.`)
  }

  const gestores = perfis.filter((p) => (p.papel === 'admin' || /^d[eé]bora/i.test(p.nome)) && p.id !== perfil?.id) // conferência: só Henrique e Débora
  return (
    <>
      <div className="topo">
        <div><div className="sub">Eventos externos e do teatro fora do horário de serviço ({INI}h–{FIM}h, seg a sex)</div><h1>Adicionais</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select className="delegar" aria-label="Pessoa" value={pessoa} onChange={(e) => setPessoaId(e.target.value)}>{perfis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mês anterior">‹</button>
          <b style={{ alignSelf: 'center' }}>{MESES[mes.getMonth()]} de {mes.getFullYear()}</b>
          <button className="btn sec" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Próximo mês">›</button>
        </div>
      </div>
      {msg && <div className="card" role="status">{msg}</div>}
      <div className="card">
        {!visiveis.length && <div className="vazio">Nenhum evento externo fora do horário neste mês para {nomes[pessoa] || 'essa pessoa'}.</div>}
        {visiveis.map((l) => (
          <div key={l.j.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 0', borderBottom: '1px solid var(--line)', opacity: l.incluido ? 1 : 0.55 }}>
            <input type="checkbox" checked={l.incluido} onChange={(e) => salvar(l, { incluido: e.target.checked })} aria-label={`Paga adicional: ${l.j.titulo}`} title="Paga adicional neste evento" />
            <div style={{ flex: 1, minWidth: 200 }}>
              <b>{l.j.titulo}</b>
              <div className="sub">{DIAS[new Date(l.j.inicio).getDay()]} {dataCurta(l.j.inicio)} · {hora(l.j.montagem_inicio || l.j.inicio)}–{hora(l.j.fim)}{l.fora ? '' : ' · dentro do horário de serviço'}</div>
              {!!l.conf.length && <div className="sub">Conferido por {l.conf.map((x) => nomes[x] || '—').join(' e ')}</div>}
            </div>
            <input type="number" min="0" step="10" defaultValue={l.valor} key={l.j.id + l.valor} style={{ width: 90 }} aria-label={`Valor: ${l.j.titulo}`} onBlur={(e) => Number(e.target.value) !== l.valor && salvar(l, { valor: Number(e.target.value) || 0 })} />
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}><input type="checkbox" checked={l.conf.includes(perfil?.id)} disabled={!l.incluido} onChange={() => conferir(l)} /> Conferi</label>
          </div>
        ))}
        <label className="sub" style={{ display: 'flex', gap: 6, marginTop: 10 }}><input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} /> Mostrar também os externos dentro do horário (para incluir à mão)</label>
      </div>
      <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }}><b style={{ fontSize: 20 }}>{brl(total)}</b><div className="sub">{incluidas.length} evento(s) · você conferiu {meusConferidos} de {incluidas.length}</div></div>
        <select className="delegar" aria-label="Enviar para" value={destino} onChange={(e) => setDestino(e.target.value)}><option value="">Enviar para conferir…</option>{gestores.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
        <button className="btn" onClick={enviar} disabled={!incluidas.length}>Enviar para conferência</button>
      </div>
    </>
  )
}
