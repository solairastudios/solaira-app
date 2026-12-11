import { useState } from 'react'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'

// Primeiro acesso do parceiro: cadastra a empresa (uma vez só)
function cpfValido(c) {
  const d = (c || '').replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r }
  return dv(9) === +d[9] && dv(10) === +d[10]
}
export default function EmpresaParceiro() {
  const { perfil, sair } = useSessao()
  const [f, setF] = useState({ seu: perfil?.nome || '', cpf: '', nome: '', cnpj: '', endereco: '' })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const cnpjOk = f.cnpj.replace(/\D/g, '').length === 14
  const cpfOk = cpfValido(f.cpf)
  async function salvar(e) {
    e.preventDefault(); setErro(''); setSalvando(true)
    const r = await supabase.rpc('parceiro_cadastrar_empresa', { p_seu_nome: f.seu, p_cpf: f.cpf, p_nome: f.nome, p_cnpj: f.cnpj, p_endereco: f.endereco })
    if (r.error) { setErro(r.error.message); setSalvando(false); return }
    window.location.reload()
  }
  return (
    <div className="centro" style={{ padding: 16 }}>
      <form className="card" style={{ width: 'min(520px, 100%)', display: 'flex', flexDirection: 'column', gap: 14 }} onSubmit={salvar}>
        <div><div className="sub">Bem-vindo, {(perfil?.nome || '').split(' ')[0]}</div><h1 style={{ margin: '4px 0 0', fontSize: 24 }}>Cadastre a sua empresa</h1></div>
        <div className="sub">Este é o cadastro da parceria de utilização do espaço da Solaira Audiovisual. Tudo o que você agendar fica registrado no nome da sua produtora. O cadastro é feito uma vez só; para mudar depois, fale com a Solaira.</div>
        <label className="campo">Seu nome completo<input required value={f.seu} onChange={muda('seu')} /></label>
        <label className="campo">Seu CPF<input required inputMode="numeric" value={f.cpf} onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 11); setF({ ...f, cpf: d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2') }) }} placeholder="000.000.000-00" />{f.cpf.replace(/\D/g, '').length === 11 && !cpfOk && <span className="sub" style={{ color: 'var(--red-ink)' }}>CPF inválido, confira os números.</span>}</label>
        <label className="campo">Nome da empresa<input required value={f.nome} onChange={muda('nome')} placeholder="Ex.: Fulano Produções" /></label>
        <label className="campo">CNPJ<input required inputMode="numeric" value={f.cnpj} onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 14); setF({ ...f, cnpj: d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2') }) }} placeholder="00.000.000/0000-00" /><span className="sub">Obrigatório. Sem CNPJ não é possível seguir com o cadastro.</span></label>
        <label className="campo">Endereço da empresa<input required value={f.endereco} onChange={muda('endereco')} placeholder="Rua, número, bairro, cidade" /></label>
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes"><button type="button" className="btn sec" onClick={sair}>Sair</button><button className="btn" disabled={salvando || !cnpjOk || !cpfOk || !f.seu.trim() || !f.nome.trim() || !f.endereco.trim()}>{salvando ? 'Salvando…' : 'Salvar e entrar'}</button></div>
      </form>
    </div>
  )
}
