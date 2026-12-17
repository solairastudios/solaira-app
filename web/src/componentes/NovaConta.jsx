import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useDados } from '../dados'
import { lerCodigo } from './boleto'

export const CATEGORIAS_CONTA = ['Luz', 'Água', 'Condomínio', 'Aluguel', 'Internet', 'Contabilidade', 'Impostos', 'Material e manutenção', 'Equipamento', 'Alimentação da equipe', 'Serviço de terceiro', 'Transporte', 'Outros']
const IMOVEIS = ['Apto 21', 'Apto 22', 'Geral']
const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const hoje = () => new Date().toISOString().slice(0, 10)

// Câmera que lê o código de barras do boleto (BarcodeDetector do navegador; senão, biblioteca zxing)
function Leitor({ onLer, onFechar }) {
  const video = useRef()
  const [erro, setErro] = useState('')
  useEffect(() => {
    let parar = false, stream, controles
    ;(async () => {
      try {
        if ('BarcodeDetector' in window) {
          const det = new window.BarcodeDetector({ formats: ['itf', 'code_128', 'qr_code'] })
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
          video.current.srcObject = stream
          await video.current.play()
          const volta = async () => {
            if (parar) return
            try { const r = await det.detect(video.current); if (r[0]?.rawValue) return onLer(r[0].rawValue) } catch { /* tenta de novo */ }
            requestAnimationFrame(volta)
          }
          volta()
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser')
          controles = await new BrowserMultiFormatReader().decodeFromVideoDevice(undefined, video.current, (r) => { if (r && !parar) onLer(r.getText()) })
        }
      } catch { setErro('Não consegui abrir a câmera. Permita o acesso à câmera ou cole o código no campo.') }
    })()
    return () => { parar = true; stream?.getTracks().forEach((t) => t.stop()); controles?.stop() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="modal-fundo" onClick={onFechar} style={{ zIndex: 80 }}>
      <div className="modal" style={{ width: 'min(460px, 100%)' }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Ler código de barras">
        <h2>Aponte para o código de barras</h2>
        <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000', minHeight: 200 }} />
        {erro ? <div role="alert" style={{ color: 'var(--red-ink)' }}>{erro}</div> : <div className="sub">Deixe o código na horizontal, bem iluminado. Leio sozinho.</div>}
        <div className="acoes"><button className="btn sec" onClick={onFechar}>Cancelar</button></div>
      </div>
    </div>
  )
}

// Cadastrar uma conta (ou despesa) do jeito mais curto possível. `conta` = lançamento existente a confirmar/editar.
export default function NovaConta({ conta, onFechar }) {
  const fixas = useDados(() => supabase.from('contas_fixas').select('*').eq('ativa', true).order('nome'), ['contas_fixas']).dados || []
  const [f, setF] = useState(() => ({
    descricao: conta?.descricao?.replace(/ · \d\d\/\d{4}$/, '') || '', categoria: conta?.categoria || '', imovel: conta?.imovel || '',
    valor: conta?.valor && Number(conta.valor) ? String(conta.valor) : '', vencimento: conta?.vencimento || hoje(), paga: conta?.status === 'pago',
    parceiro: (conta?.parceiro_pct || 0) > 0, codigo: conta?.codigo_barras || '', conta_fixa_id: conta?.conta_fixa_id || null,
  }))
  const [arq, setArq] = useState(null)
  const [lendo, setLendo] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const arqRef = useRef()
  const muda = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const pct = fixas.find((c) => c.id === f.conta_fixa_id)?.parceiro_pct || 50
  const valorNum = Number(String(f.valor).replace(/\./g, '').replace(',', '.')) || 0

  function usarCodigo(bruto) {
    const r = lerCodigo(bruto)
    if (!r) { setAviso('Esse código não parece de boleto ou conta (precisa ter 44, 47 ou 48 números).'); return }
    setF((x) => ({ ...x, codigo: r.codigo, valor: r.valor ? String(r.valor) : x.valor, vencimento: r.vencimento || x.vencimento }))
    setAviso(`Código lido${r.valor ? ': ' + brl(r.valor) : ''}${r.vencimento ? ', vence ' + r.vencimento.split('-').reverse().join('/') : ''}. Confira os campos.`)
  }
  const daFixa = (c) => setF({ ...f, conta_fixa_id: c.id, descricao: c.nome, categoria: c.categoria, imovel: c.imovel || '', parceiro: c.parceiro_pct > 0, valor: f.valor || (c.valor_estimado ? String(c.valor_estimado) : '') })

  async function salvar(e) {
    e.preventDefault()
    setErro('')
    if (!f.descricao.trim()) return setErro('Diga o que é a conta (ex.: Conta de luz Apto 21, bolo da equipe).')
    if (!valorNum) return setErro('Coloque o valor.')
    if (!f.categoria) return setErro('Escolha a categoria.')
    setSalvando(true)
    let comprovante = conta?.comprovante_url || null
    if (arq) {
      comprovante = `contas/${Date.now()}-${arq.name.replace(/[^\w.-]/g, '_')}`
      const up = await supabase.storage.from('anexos').upload(comprovante, arq)
      if (up.error) { setSalvando(false); return setErro('Não consegui subir o arquivo: ' + up.error.message) }
    }
    const fixa = fixas.find((c) => c.id === f.conta_fixa_id)
    const dados = {
      tipo: 'despesa', categoria: f.categoria, descricao: conta?.esperada ? `${f.descricao.trim()} · ${f.vencimento.slice(5, 7)}/${f.vencimento.slice(0, 4)}` : f.descricao.trim(),
      valor: valorNum, vencimento: f.vencimento, status: f.paga ? 'pago' : 'a_pagar', pago_em: f.paga ? hoje() : null,
      codigo_barras: f.codigo || null, comprovante_url: comprovante, imovel: f.imovel || null, conta_fixa_id: f.conta_fixa_id,
      parceiro_pct: f.parceiro ? (fixa?.parceiro_pct || 50) : 0, esperada: false,
    }
    const r = conta?.id ? await supabase.from('lancamentos').update(dados).eq('id', conta.id) : await supabase.from('lancamentos').insert(dados)
    setSalvando(false)
    if (r.error) return setErro(r.error.message)
    // aprende o dia e o valor da conta fixa para lembrar nos próximos meses
    if (fixa) {
      const dia = Number(f.vencimento.slice(8, 10))
      await supabase.from('contas_fixas').update({ dia_vencimento: fixa.dia_vencimento || dia, valor_estimado: valorNum }).eq('id', fixa.id)
      await supabase.rpc('gerar_contas_do_mes').then(() => {})
    }
    onFechar()
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" style={{ width: 'min(560px, 100%)' }} onClick={(e) => e.stopPropagation()} onSubmit={salvar} aria-label="Nova conta">
        <div className="sub">Financeiro</div>
        <h2>{conta?.esperada ? 'Chegou a conta?' : conta?.id ? 'Editar conta' : 'Nova conta'}</h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button type="button" className="btn" style={{ padding: 14, flexDirection: 'column', gap: 2 }} onClick={() => arqRef.current?.click()}><span style={{ fontSize: 22 }}>📷</span>Foto ou PDF</button>
          <button type="button" className="btn" style={{ padding: 14, flexDirection: 'column', gap: 2 }} onClick={() => setLendo(true)}><span style={{ fontSize: 22 }}>▮▯▮</span>Ler código de barras</button>
        </div>
        <input ref={arqRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={(e) => { setArq(e.target.files?.[0] || null); if (e.target.files?.[0]) setAviso('Anexado. Preencha o que está escrito na conta (ou mande a foto para o Claude no chat que ele lê e lança).') }} />
        {arq && <div className="sub">📎 {arq.name} <button type="button" className="btn sec peq" onClick={() => setArq(null)}>tirar</button></div>}
        {aviso && <div className="sub" role="status" style={{ whiteSpace: 'normal', color: 'var(--green-ink)' }}>{aviso}</div>}

        {!conta?.id && !!fixas.length && <div>
          <div className="sub" style={{ marginBottom: 6 }}>É uma conta de todo mês? Toque:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {fixas.map((c) => <button type="button" key={c.id} aria-pressed={f.conta_fixa_id === c.id} className={'btn peq ' + (f.conta_fixa_id === c.id ? '' : 'sec')} onClick={() => daFixa(c)}>{c.nome}</button>)}
          </div>
        </div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 10 }}>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>O que é
            <input value={f.descricao} onChange={muda('descricao')} placeholder="Ex.: Conta de luz Apto 21, fechadura, bolo da equipe" />
          </label>
          <label className="campo">Valor (R$)<input inputMode="decimal" value={f.valor} onChange={muda('valor')} placeholder="0,00" /></label>
          <label className="campo">Vence em<input type="date" value={f.vencimento} onChange={muda('vencimento')} /></label>
          <label className="campo">Categoria
            <select value={f.categoria} onChange={muda('categoria')}><option value="">Escolha…</option>{CATEGORIAS_CONTA.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="campo">Imóvel
            <select value={f.imovel} onChange={muda('imovel')}><option value="">—</option>{IMOVEIS.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="campo" style={{ gridColumn: '1 / -1' }}>Código de barras ou linha digitável
            <input value={f.codigo} onChange={(e) => { setF({ ...f, codigo: e.target.value }); if (e.target.value.replace(/\D/g, '').length >= 44) usarCodigo(e.target.value) }} placeholder="Cole aqui ou use a câmera" inputMode="numeric" />
          </label>
        </div>

        <div className="seg" role="radiogroup" aria-label="Situação">
          <button type="button" role="radio" aria-checked={!f.paga} className={'btn ' + (!f.paga ? '' : 'sec')} onClick={() => setF({ ...f, paga: false })}>A pagar</button>
          <button type="button" role="radio" aria-checked={f.paga} className={'btn ' + (f.paga ? '' : 'sec')} onClick={() => setF({ ...f, paga: true })}>Já paguei</button>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600 }}>
          <input type="checkbox" checked={f.parceiro} onChange={(e) => setF({ ...f, parceiro: e.target.checked })} />
          {pct === 100 ? 'O parceiro paga tudo' : 'O parceiro paga metade'}{f.parceiro && valorNum ? <span className="sub"> · parceiro deve {brl(valorNum * pct / 100)}</span> : null}
        </label>
        {erro && <div role="alert" style={{ color: 'var(--red-ink)' }}>{erro}</div>}
        <div className="acoes">
          <button type="button" className="btn sec" onClick={onFechar}>Fechar</button>
          <button className="btn" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar conta'}</button>
        </div>
        {lendo && <Leitor onLer={(c) => { setLendo(false); usarCodigo(c) }} onFechar={() => setLendo(false)} />}
      </form>
    </div>
  )
}
