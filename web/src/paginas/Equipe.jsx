import { supabase } from '../supabase'
import { useDados } from '../dados'
import { iniciais } from '../util'
import { useNavigate } from 'react-router-dom'
import { useSessao } from '../sessao'
import { RecadosGestao } from '../componentes/ParceiroExtras'

const PAPEIS = { pendente: 'Pendente (sem acesso)', equipe: 'Equipe · dashboard e agendamentos', financeiro: 'Gestão · + orçamentos e financeiro', admin: 'Administrador · tudo', telao: 'Telão (só exibição)', parceiro: 'Parceiro · só agenda, equipamentos e demandas', cliente: 'Cliente · só o portal da própria empresa' }

export default function Equipe() {
  const pessoas = useDados(() => supabase.from('perfis').select('*').order('criado_em'), ['perfis']).dados || []
  const pendentes = pessoas.filter((p) => p.papel === 'pendente')
  const parcerias = useDados(() => supabase.from('parcerias').select('parceiro_id,valida_ate'), ['parcerias']).dados || []
  const dadosParc = useDados(() => supabase.from('parceiro_dados').select('parceiro_id,cpf'), ['parceiro_dados']).dados || []
  const { verComo, perfil: eu } = useSessao()
  const ir = useNavigate()
  const simular = (p) => { verComo(p); ir('/') }

  async function muda(p, campo, valor) {
    await supabase.from('perfis').update({ [campo]: valor }).eq('id', p.id)
  }

  return (
    <>
      <div className="topo"><div><div className="sub">Quem pode entrar e o que cada um vê</div><h1>Equipe e acessos</h1></div></div>
      {!!pendentes.length && <div className="alerta"><span className="tag">AGUARDANDO</span><b>{pendentes.length} pessoa(s) esperando liberação</b></div>}
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="tabela">
          <thead><tr><th>Pessoa</th><th>Função</th><th>Acesso</th><th>Empresa</th><th>Turno</th><th>Cor</th><th>Ver como</th></tr></thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.id}>
                <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="av" style={{ background: p.cor }}>{iniciais(p.nome)}</span><div><input defaultValue={p.nome} onBlur={(e) => e.target.value !== p.nome && muda(p, 'nome', e.target.value)} style={{ border: 0, fontWeight: 700, fontSize: 14, padding: 0 }} /><div className="sub">{p.email}</div></div></div></td>
                <td><input defaultValue={p.funcao || ''} placeholder="Ex.: Editor" onBlur={(e) => muda(p, 'funcao', e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px' }} /></td>
                <td><select value={p.papel} onChange={(e) => muda(p, 'papel', e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', minHeight: 40 }}>{Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td style={{ minWidth: 190 }}>
                  <input defaultValue={p.empresa || ''} placeholder={p.papel === 'parceiro' ? 'Empresa do parceiro' : 'Solaira Produções Artísticas e Musicais Ltda'} onBlur={(e) => e.target.value !== (p.empresa || '') && muda(p, 'empresa', e.target.value.trim() || null)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', width: '100%' }} aria-label={'Empresa de ' + p.nome} />
                  {p.papel === 'parceiro' && <input defaultValue={p.empresa_cnpj || ''} placeholder="CNPJ" onBlur={(e) => e.target.value !== (p.empresa_cnpj || '') && muda(p, 'empresa_cnpj', e.target.value.trim() || null)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', width: '100%', marginTop: 6 }} aria-label={'CNPJ de ' + p.nome} />}
                  {p.papel === 'parceiro' && <input key={'cpf' + (dadosParc.find((x) => x.parceiro_id === p.id)?.cpf || '')} defaultValue={dadosParc.find((x) => x.parceiro_id === p.id)?.cpf || ''} placeholder="CPF do responsável" onBlur={(e) => supabase.from('parceiro_dados').upsert({ parceiro_id: p.id, cpf: e.target.value.trim() || null, atualizado_em: new Date().toISOString() })} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', width: '100%', marginTop: 6 }} aria-label={'CPF de ' + p.nome} />}
                  {p.papel === 'parceiro' && <input defaultValue={p.empresa_endereco || ''} placeholder="Endereço" onBlur={(e) => e.target.value !== (p.empresa_endereco || '') && muda(p, 'empresa_endereco', e.target.value.trim() || null)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', width: '100%', marginTop: 6 }} aria-label={'Endereço de ' + p.nome} />}
                  {p.papel === 'parceiro' && <label className="sub" style={{ display: 'block', marginTop: 6 }}>Parceria até <input type="date" defaultValue={parcerias.find((x) => x.parceiro_id === p.id)?.valida_ate || '2027-03-14'} key={parcerias.find((x) => x.parceiro_id === p.id)?.valida_ate} onBlur={(e) => e.target.value && supabase.from('parcerias').upsert({ parceiro_id: p.id, valida_ate: e.target.value })} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 8px' }} /></label>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <input type="time" defaultValue={p.turno_inicio?.slice(0, 5)} onBlur={(e) => muda(p, 'turno_inicio', e.target.value)} /> – <input type="time" defaultValue={p.turno_fim?.slice(0, 5)} onBlur={(e) => muda(p, 'turno_fim', e.target.value)} />
                </td>
                <td><input type="color" defaultValue={p.cor} onBlur={(e) => muda(p, 'cor', e.target.value)} aria-label="Cor da pessoa" /></td>
                <td>{p.id !== eu?.id && <button className="btn sec peq" title={'Ver o sistema como ' + p.nome} onClick={() => simular(p)}>👁 Ver como</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pessoas.some((p) => p.papel === 'parceiro') && <RecadosGestao parceiros={pessoas.filter((p) => p.papel === 'parceiro')} />}
      <div className="sub">🏢 <b>Empresa</b>: quem é da equipe ou da gestão aparece como Solaira Produções Artísticas e Musicais Ltda. O parceiro cadastra o próprio CPF, a empresa, o CNPJ e o endereço no primeiro acesso; depois disso, só você muda aqui: tudo o que ele agendar fica registrado como produção dessa empresa, e ele não consegue mudar isso.</div>
      <div className="sub">👁 <b>Ver como</b> mostra o sistema exatamente com o menu e as telas daquela pessoa, para você decidir o que cada um precisa ver. Nada é salvo durante a simulação.</div>
      <div className="sub">Equipe vê dashboard e agendamentos. Gestão (ex.: Rafa, Débora) vê também orçamentos e financeiro. Quem entra pela primeira vez fica "Pendente" até ser liberado aqui.</div>
    </>
  )
}
