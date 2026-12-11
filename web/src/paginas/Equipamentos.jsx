import { useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { brl } from './Fornecedores'

export const CATEGORIAS = ['Câmeras', 'Lentes', 'Áudio', 'Iluminação', 'Suportes e tripés', 'Projeção', 'Energia e cabos', 'Armazenamento', 'Outros']
const SIT = { disponivel: ['No estúdio', 'p-grn'], fora: ['Fora do estúdio', 'p-amb'], manutencao: ['Em manutenção', 'p-red'] }

export default function Equipamentos() {
  const { gestao, parceiro } = useSessao()
  const [cat, setCat] = useState('')
  const [sit, setSit] = useState('')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState(null)
  const espacos = useDados(() => supabase.from('espacos').select('id,nome,tipo').eq('tipo', 'sala').order('ordem'), ['espacos']).dados || []
  const itens = useDados(() => supabase.from('equipamentos').select('*, espacos:casa_espaco_id(nome)').order('categoria').order('nome'), ['equipamentos']).dados || []
  const lista = itens.filter((i) => (!cat || i.categoria === cat) && (!sit || i.situacao === sit) && [i.nome, i.marca_modelo, i.codigo, i.dono].join(' ').toLowerCase().includes(busca.toLowerCase()))
  const fora = itens.filter((i) => i.situacao === 'fora')

  async function situacao(i, s) {
    let destino = null
    if (s === 'fora') { destino = prompt(`Para onde vai "${i.nome}"? (ex.: Teatro Municipal)`); if (destino === null) return }
    await supabase.from('equipamentos').update({ situacao: s, fora_destino: s === 'fora' ? destino : null, atualizado_em: new Date().toISOString() }).eq('id', i.id)
  }

  return (
    <>
      <div className="topo">
        <div><div className="sub">{itens.length} itens · {fora.length} fora do estúdio agora</div><h1>Equipamentos</h1></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <label><span className="sr">Buscar</span><input placeholder="Buscar nome, modelo ou código…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px', minHeight: 44 }} /></label>
          {gestao && <button className="btn" onClick={() => setAberto({})}>+ Equipamento</button>}
        </div>
      </div>
      {fora.length > 0 && <div className="alerta" style={{ background: '#B54708' }}><span className="tag" style={{ color: '#B54708' }}>FORA DO ESTÚDIO</span><b>{fora.map((i) => `${i.nome}${i.fora_destino ? ' → ' + i.fora_destino : ''}`).join(' · ')}</b></div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className={'btn peq ' + (cat === '' ? '' : 'sec')} onClick={() => setCat('')}>Todas</button>
        {CATEGORIAS.map((c) => <button key={c} className={'btn peq ' + (cat === c ? '' : 'sec')} onClick={() => setCat(c)}>{c}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className={'btn peq ' + (sit === '' ? '' : 'sec')} onClick={() => setSit('')}>Qualquer situação</button>
        {Object.entries(SIT).map(([k, v]) => <button key={k} className={'btn peq ' + (sit === k ? '' : 'sec')} onClick={() => setSit(k)}>{v[0]}</button>)}
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        {!lista.length && <div className="vazio">Nenhum equipamento cadastrado aqui ainda.</div>}
        {!!lista.length && (
          <table className="tabela">
            <thead><tr><th>Equipamento</th><th>Categoria</th>{!parceiro && <th>Propriedade</th>}<th>Casa</th><th>Situação</th><th>Locação interna</th>{!parceiro && <th></th>}</tr></thead>
            <tbody>{lista.map((i) => (
              <tr key={i.id}>
                <td><b>{i.nome}</b>{i.quantidade > 1 && <span className="sub"> · {i.quantidade} un.</span>}<div className="sub">{[i.marca_modelo, i.codigo && `cód. ${i.codigo}`].filter(Boolean).join(' · ')}</div></td>
                <td>{i.categoria || '—'}</td>
                {!parceiro && <td>{i.propriedade === 'Solaira Studios' ? <span className="pill p-grn">Solaira</span> : <span className="pill p-gry">Terceiro{i.dono ? ` · ${i.dono}` : ''}</span>}</td>}
                <td>{i.espacos?.nome || '—'}</td>
                <td><span className={'pill ' + SIT[i.situacao][1]}>{SIT[i.situacao][0]}</span>{i.situacao === 'fora' && i.fora_destino && <div className="sub">→ {i.fora_destino}</div>}</td>
                <td>{i.cobra_locacao ? <span className="pill p-amb">{i.preco_locacao != null ? brl(i.preco_locacao) : 'preço a definir'}</span> : <span className="sub">incluso</span>}</td>
                {!parceiro && <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  {i.situacao !== 'fora' ? <button className="btn sec peq" onClick={() => situacao(i, 'fora')}>Saiu</button> : <button className="btn sec peq" onClick={() => situacao(i, 'disponivel')}>Voltou</button>}{' '}
                  {gestao && <button className="btn sec peq" onClick={() => setAberto(i)}>Editar</button>}
                </td>}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <div className="sub">Em breve: etiqueta com código de barras em cada item, pra bipar na saída e na volta.</div>
      {aberto && <EquipModal e={aberto} espacos={espacos} onFechar={() => setAberto(null)} />}
    </>
  )
}

function EquipModal({ e, espacos, onFechar }) {
  const [f, setF] = useState({ nome: e.nome || '', categoria: e.categoria || 'Câmeras', marca_modelo: e.marca_modelo || '', quantidade: e.quantidade || 1, propriedade: e.propriedade || 'Solaira Studios', dono: e.dono || '', casa_espaco_id: e.casa_espaco_id || '', codigo: e.codigo || '', observacoes: e.observacoes || '', cobra_locacao: !!e.cobra_locacao, preco_locacao: e.preco_locacao ?? '', alto_volume: !!e.alto_volume, de_banda: !!e.de_banda })
  const [erro, setErro] = useState('')
  const muda = (k) => (ev) => setF({ ...f, [k]: ev.target.value })
  async function salvar(ev) {
    ev.preventDefault()
    const dados = { ...f, preco_locacao: f.cobra_locacao && f.preco_locacao !== '' ? Number(String(f.preco_locacao).replace(/\./g, '').replace(',', '.')) : null, quantidade: Number(f.quantidade) || 1, casa_espaco_id: f.casa_espaco_id || null, codigo: f.codigo || null, dono: f.propriedade === 'Solaira Studios' ? null : f.dono, atualizado_em: new Date().toISOString() }
    const r = e.id ? await supabase.from('equipamentos').update(dados).eq('id', e.id) : await supabase.from('equipamentos').insert(dados)
    if (r.error) { setErro(r.error.message.includes('duplicate') ? 'Esse código já está em outro equipamento.' : r.error.message); return }
    onFechar()
  }
  async function apagar() {
    if (!confirm('Apagar este equipamento do cadastro?')) return
    await supabase.from('equipamentos').delete().eq('id', e.id)
    onFechar()
  }
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(ev) => ev.stopPropagation()} onSubmit={salvar}>
        <h2>{e.id ? 'Editar equipamento' : 'Novo equipamento'}</h2>
        <div className="form">
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Nome<input required value={f.nome} onChange={muda('nome')} placeholder="Ex.: Tocha de LED, Sony A6400 nº3" /></label>
          <label className="campo">Categoria<select value={f.categoria} onChange={muda('categoria')}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="campo">Marca / modelo<input value={f.marca_modelo} onChange={muda('marca_modelo')} /></label>
          <label className="campo">Quantidade<input type="number" min="1" value={f.quantidade} onChange={muda('quantidade')} /></label>
          <label className="campo">Propriedade<select value={f.propriedade} onChange={muda('propriedade')}><option>Solaira Studios</option><option>Terceiro</option></select></label>
          {f.propriedade !== 'Solaira Studios' && <label className="campo">De quem é<input value={f.dono} onChange={muda('dono')} placeholder="Nome do dono" /></label>}
          <label className="campo">Casa (onde fica)<select value={f.casa_espaco_id} onChange={muda('casa_espaco_id')}><option value="">—</option>{espacos.filter((s) => !s.nome.startsWith('Estúdio inteiro')).map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
          <label className="campo">Código / etiqueta<input value={f.codigo} onChange={muda('codigo')} placeholder="Ex.: SOL-0012 (para o código de barras)" /></label>
          <label className="campo">Para parceiros<select value={f.cobra_locacao ? 'sim' : 'nao'} onChange={(ev) => setF({ ...f, cobra_locacao: ev.target.value === 'sim' })}><option value="nao">Incluso (fixo do estúdio)</option><option value="sim">Locação interna (cobrado à parte)</option></select></label>
          <label className="campo">Volume<select value={f.alto_volume ? 'sim' : 'nao'} onChange={(ev) => setF({ ...f, alto_volume: ev.target.value === 'sim' })}><option value="nao">Normal</option><option value="sim">Som alto · no Estúdio 1 só até as 22h</option></select></label>
          <label className="campo">Uso<select value={f.de_banda ? 'sim' : 'nao'} onChange={(ev) => setF({ ...f, de_banda: ev.target.value === 'sim' })}><option value="nao">Geral · aparece em todo agendamento</option><option value="sim">De banda · só em gravação de áudio e ensaio</option></select></label>
          {f.cobra_locacao && <label className="campo">Preço da locação (R$ por agendamento)<input inputMode="decimal" value={f.preco_locacao} onChange={muda('preco_locacao')} placeholder="0,00" /></label>}
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Observações<textarea value={f.observacoes} onChange={muda('observacoes')} /></label>
        </div>
        {f.propriedade !== 'Solaira Studios' && <div className="sub">Equipamento de terceiro: só sai do estúdio com combinação com o dono.</div>}
        {erro && <div className="pill p-red" style={{ whiteSpace: 'normal', padding: 8 }}>{erro}</div>}
        <div className="acoes">
          {e.id && <button type="button" className="btn sec" style={{ marginRight: 'auto', color: 'var(--red-ink)' }} onClick={apagar}>Apagar</button>}
          <button type="button" className="btn sec" onClick={onFechar}>Fechar</button><button className="btn">Salvar</button>
        </div>
      </form>
    </div>
  )
}
