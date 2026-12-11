// Perguntas do Estúdio 3: fundo infinito e iluminação para reservar
export const FUNDOS_INFINITOS = [['', 'Não vai usar'], ['cinza', 'Cinza'], ['bege', 'Bege'], ['chroma', 'Chroma key (verde)']]
export const ILUMINACAO = ['Tripé de iluminação', 'Softbox', 'Octabox', 'Balão chinês', 'Snoot']

export default function Estudio3({ f, setF, pessoas, equips = [], parceiro, ocupados = new Set(), rotulo }) {
  const luz = ILUMINACAO.map((n) => equips.find((e) => e.nome === n)).filter(Boolean)
  const marcar = (id) => setF({ ...f, equipamentos: f.equipamentos.includes(id) ? f.equipamentos.filter((x) => x !== id) : [...f.equipamentos, id] })
  return (
    <div className="estudio3" style={{ gridColumn: '1 / -1' }}>
      <b>🎞 Estúdio 3</b>
      <div className="campo">Vai usar o fundo infinito? Qual?
        <div className="seg-linha">{FUNDOS_INFINITOS.map(([k, n]) => (
          <button type="button" key={k || 'nao'} className={'btn peq ' + ((f.fundo_infinito || '') === k ? '' : 'sec')} onClick={() => setF({ ...f, fundo_infinito: k, fundo_pintado: k ? f.fundo_pintado : null, fundo_pintor: k ? f.fundo_pintor : '' })}>{n}</button>
        ))}</div>
      </div>
      {!!f.fundo_infinito && <div className="campo">O fundo infinito já está pintado de {FUNDOS_INFINITOS.find(([k]) => k === f.fundo_infinito)?.[1].toLowerCase()}?
        <div className="seg-linha">
          <button type="button" className={'btn peq ' + (f.fundo_pintado === true ? '' : 'sec')} onClick={() => setF({ ...f, fundo_pintado: true, fundo_pintor: '' })}>Sim, já está pintado</button>
          <button type="button" className={'btn peq ' + (f.fundo_pintado === false ? '' : 'sec')} onClick={() => setF({ ...f, fundo_pintado: false })}>Não, precisa pintar</button>
        </div>
      </div>}
      {f.fundo_pintado === false && (parceiro
        ? <div className="sub">A equipe da Solaira recebe a tarefa de pintar o fundo antes do seu horário.</div>
        : <label className="campo">Quem vai pintar?
            <select value={f.fundo_pintor || ''} onChange={(e) => setF({ ...f, fundo_pintor: e.target.value })}><option value="">— escolha —</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
            <span className="sub">Vira uma tarefa urgente para essa pessoa, com prazo de 1 dia antes, para dar tempo de secar.</span>
          </label>)}
      {!!luz.length && <div className="campo">{rotulo || 'Iluminação para reservar'}
        <div className="seg-linha">{luz.map((e) => {
          const on = f.equipamentos.includes(e.id), ocupado = ocupados.has(e.id) && !on
          return <button type="button" key={e.id} disabled={ocupado} className={'btn peq ' + (on ? '' : 'sec')} onClick={() => marcar(e.id)}>{on ? '✓ ' : '+ '}{e.nome}{ocupado ? ' · reservado' : ''}</button>
        })}</div>
      </div>}
    </div>
  )
}
