import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'

const OPCOES = [['equipe', 'Equipe'], ['financeiro', 'Gestão'], ['cliente', 'Cliente'], ['parceiro', 'Parceiro'], ['telao', 'Telão'], ['admin', 'Administrador']]
const quando = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 60 ? `há ${Math.max(m, 1)} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dia(s)` }

// Destaque no dashboard do admin: pessoas novas esperando acesso
export default function LiberarAcesso() {
  const pend = useDados(() => supabase.from('perfis').select('id,nome,email,criado_em').eq('papel', 'pendente').eq('ativo', true).order('criado_em'), ['perfis']).dados || []
  const clientes = useDados(() => supabase.from('clientes').select('id,nome,portal_local').order('nome'), ['clientes']).dados || []
  const [papel, setPapel] = useState({})
  const [cli, setCli] = useState({})
  const [feito, setFeito] = useState({})
  if (!pend.length) return null
  async function liberar(p) {
    const papelEscolhido = papel[p.id] || 'equipe'
    const mudanca = { papel: papelEscolhido }
    if (papelEscolhido === 'cliente') {
      if (!cli[p.id]) return alert('Escolha de qual cliente essa pessoa é, para ela cair no portal certo.')
      mudanca.cliente_id = cli[p.id]
      // deixa o e-mail liberado no cliente também, para valer em um próximo acesso
      await supabase.from('cliente_acessos').insert({ cliente_id: cli[p.id], email: p.email, nome: p.nome || null })
    }
    const r = await supabase.from('perfis').update(mudanca).eq('id', p.id)
    if (r.error) alert(r.error.message); else setFeito({ ...feito, [p.id]: papelEscolhido })
  }
  async function recusar(p) {
    if (!confirm(`Recusar o acesso de ${p.nome || p.email}? A pessoa continua sem entrar no app.`)) return
    await supabase.from('perfis').update({ ativo: false }).eq('id', p.id)
    setFeito({ ...feito, [p.id]: 'recusado' })
  }
  return (
    <div className="liberar">
      <div className="liberar-cab"><span className="tag">LIBERAR ACESSO</span><b>{pend.length === 1 ? '1 pessoa nova esperando para entrar' : `${pend.length} pessoas novas esperando para entrar`}</b></div>
      {pend.map((p) => (
        <div key={p.id} className="liberar-linha">
          <div style={{ flex: 1, minWidth: 180 }}>
            <b>Liberar acesso para {p.nome || p.email}</b>
            <div className="sub">{p.email}{p.criado_em ? ` · pediu ${quando(p.criado_em)}` : ''}</div>
          </div>
          {feito[p.id] ? <span className="pill p-grn">{feito[p.id] === 'recusado' ? 'Recusado' : `Liberado como ${OPCOES.find((o) => o[0] === feito[p.id])?.[1]}`}</span> : <>
            <select value={papel[p.id] || 'equipe'} onChange={(e) => setPapel({ ...papel, [p.id]: e.target.value })} aria-label={'Acesso de ' + (p.nome || p.email)}>
              {OPCOES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
            {papel[p.id] === 'cliente' && <select value={cli[p.id] || ''} onChange={(e) => setCli({ ...cli, [p.id]: e.target.value })} aria-label={'Cliente de ' + (p.nome || p.email)}>
              <option value="">De qual cliente?</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.portal_local ? ' · portal do teatro' : ''}</option>)}
            </select>}
            <button className="btn" onClick={() => liberar(p)}>Liberar</button>
            <button className="btn sec" onClick={() => recusar(p)}>Recusar</button>
          </>}
        </div>
      ))}
    </div>
  )
}
