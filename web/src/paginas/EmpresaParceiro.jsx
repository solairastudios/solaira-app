import { useState } from 'react'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'

// Primeiro acesso do parceiro: cadastra a empresa (uma vez só)
export default function EmpresaParceiro() {
  const { perfil, sair } = useSessao()
  const [f, setF] = useState({ nome: '', cnpj: '', endereco: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault(); setErro(''); setSalvando(true)
    const r = await supabase.rpc('parceiro_cadastrar_empresa', { p_nome: f.nome, p_cnpj: f.cnpj, p_endereco: f.endereco })
    if (r.error) { setErro(r.error.message); setSalvando(false); return }
    window.location.reload()
  }
  return (
    <div className="centro" style={{ padding: 16 }}>
      <form className="card" style={{ width: 'min(520px, 100%)', display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={salvar}>
        <div><div className="sub">Bem-vindo, {(perfil?.nome || '').split(' ')[0]}</div><h1 style={{ margin: '4px 0 0', fontSize: 24 }}>Cadastre a sua empresa</h1></div>
        <div className="sub">Tudo o que você agendar no estúdio fica registrado no nome da sua produtora. Esse cadastro é feito uma vez só; para mudar depois, fale com a Solaira.</div>
        <label className="campo">Nome da empresa<input required value={f.nome} onChange={muda('nome')} placeholder="Ex.: Fulano Produções" /></label>
        <label className="campo">CNPJ<input required inputMode="numeric" value={f.cnpj} onChange={muda('cnpj')} placeholder="00.000.000/0000-00" /></label>
        <label className="campo">Endereço<input required value={f.endereco} onChange={muda('endereco')} placeholder="Rua, número, bairro, cidade" /></label>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={sair}>Sair</button><button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar e entrar'}</button></div>
      </form>
    </div>
  )
}
