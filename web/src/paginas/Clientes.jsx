import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'

export default function Clientes() {
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(null)
  const clientes = useDados(() => supabase.from('clientes').select('*').order('nome'), ['clientes']).dados || []
  const lista = clientes.filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase()))

  return (
    <>
      <div className="topo">
        <div><div className="sub">{clientes.length} clientes</div><h1>Clientes</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="campo" style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px', minHeight: 44 }} placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <button className="btn" onClick={() => setAberto({})}>+ Novo cliente</button>
        </div>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {!lista.length && <div className="vazio">Nenhum cliente ainda.</div>}
        {!!lista.length && (
          <table className="tabela">
            <thead><tr><th>Cliente</th><th>Contato</th><th>Telefone</th><th>E-mail</th><th></th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.nome}</b> {c.recorrente && <span className="pill p-blu">recorrente</span>}{c.documento && <div className="sub">{c.documento}</div>}</td>
                  <td>{c.contato || '—'}</td><td>{c.telefone || '—'}</td><td>{c.email || '—'}</td>
                  <td><button className="btn sec peq" onClick={() => setAberto(c)}>Editar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {aberto && <ClienteModal c={aberto} onFechar={() => setAberto(null)} />}
    </>
  )
}

function ClienteModal({ c, onFechar }) {
  const [f, setF] = useState({ nome: c.nome || '', documento: c.documento || '', contato: c.contato || '', telefone: c.telefone || '', email: c.email || '', recorrente: c.recorrente || false, observacoes: c.observacoes || '' })
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  async function salvar(e) {
    e.preventDefault()
    if (c.id) await supabase.from('clientes').update(f).eq('id', c.id)
    else await supabase.from('clientes').insert(f)
    onFechar()
  }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={salvar}>
        <h2>{c.id ? 'Editar cliente' : 'Novo cliente'}</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Nome<input required value={f.nome} onChange={muda('nome')} /></label>
          <label className="campo">CPF / CNPJ<input value={f.documento} onChange={muda('documento')} /></label>
          <label className="campo">Pessoa de contato<input value={f.contato} onChange={muda('contato')} /></label>
          <label className="campo">Telefone / WhatsApp<input value={f.telefone} onChange={muda('telefone')} /></label>
          <label className="campo">E-mail<input type="email" value={f.email} onChange={muda('email')} /></label>
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={f.recorrente} onChange={muda('recorrente')} style={{ minHeight: 0, width: 18, height: 18 }} /> Cliente recorrente</label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Observações<textarea value={f.observacoes} onChange={muda('observacoes')} /></label>
        </div>
        <div className="acoes"><button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Salvar</button></div>
      </form>
    </div>
  )
}
