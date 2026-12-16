import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { useSessao } from '../sessao'

// "Chrome no Windows", "Safari no iPhone"... a partir do texto que o navegador manda.
function descreve(ua) {
  const t = ua || ''
  const sistema = /iPhone/.test(t) ? 'iPhone' : /iPad/.test(t) ? 'iPad' : /Android/.test(t) ? 'Android' : /Windows/.test(t) ? 'Windows' : /Mac OS X|Macintosh/.test(t) ? 'Mac' : /Linux/.test(t) ? 'Linux' : null
  const navegador = /Edg\//.test(t) ? 'Edge' : /OPR\/|Opera/.test(t) ? 'Opera' : /Firefox|FxiOS/.test(t) ? 'Firefox' : /Chrome|CriOS/.test(t) ? 'Chrome' : /Safari/.test(t) ? 'Safari' : null
  const celular = ['iPhone', 'iPad', 'Android'].includes(sistema)
  if (!navegador && !sistema) return { nome: 'Aparelho desconhecido', celular: false }
  return { nome: [navegador || 'Navegador', sistema && 'no ' + sistema].filter(Boolean).join(' '), celular }
}

function quando(d) {
  if (!d) return '—'
  const x = new Date(d)
  const min = Math.round((Date.now() - x.getTime()) / 60000)
  if (min < 2) return 'agora há pouco'
  if (min < 60) return `há ${min} min`
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`
  return x.toLocaleDateString('pt-BR') + ' às ' + x.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export default function Seguranca() {
  const { simulando, sair } = useSessao()
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('minhas_sessoes')
    if (error) { setErro('Não consegui carregar os aparelhos. Tente de novo em instantes.'); setLista([]); return }
    setLista(data || [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const outras = (lista || []).filter((s) => !s.atual)

  async function desconectar(s) {
    if (simulando) { setErro('No modo "ver como" nada é alterado.'); return }
    if (!window.confirm(`Desconectar "${descreve(s.user_agent).nome}"? Quem estiver nele precisará entrar de novo com a senha.`)) return
    setErro(''); setOk(''); setOcupado(true)
    const { error } = await supabase.rpc('encerrar_sessao', { p_id: s.id })
    setOcupado(false)
    if (error) { setErro('Não foi possível desconectar esse aparelho.'); return }
    setOk('Aparelho desconectado.')
    carregar()
  }

  async function sairDosOutros() {
    if (simulando) { setErro('No modo "ver como" nada é alterado.'); return }
    if (!window.confirm('Sair de todos os outros aparelhos? Só este continua conectado.')) return
    setErro(''); setOk(''); setOcupado(true)
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    setOcupado(false)
    if (error) { setErro('Não foi possível desconectar os outros aparelhos.'); return }
    setOk('Pronto: só este aparelho continua conectado.')
    carregar()
  }

  async function sairDeTodos() {
    if (simulando) { setErro('No modo "ver como" nada é alterado.'); return }
    if (!window.confirm('Sair de todos os aparelhos, inclusive este? Você vai precisar entrar de novo.')) return
    setOcupado(true)
    await supabase.auth.signOut({ scope: 'global' })
    sair()
  }

  return (
    <>
      <div className="topo"><div><div className="sub">Onde a sua conta está aberta</div><h1>Segurança</h1></div></div>

      <div className="card" style={{ maxWidth: 720 }}>
        <div className="sub" style={{ marginBottom: 10 }}>
          Se algum aparelho aparecer e você não reconhece, desconecte e troque a sua senha. Quem for desconectado pode continuar abrindo o app por até cerca de uma hora, e depois precisa entrar de novo.
        </div>

        {erro && <div className="alerta" role="alert" style={{ marginBottom: 10 }}>{erro}</div>}
        {ok && <div className="sub" role="status" style={{ marginBottom: 10, color: 'var(--ok, #1a7f4b)' }}>{ok}</div>}

        {lista === null && <div className="sub">Carregando…</div>}
        {lista && !lista.length && !erro && <div className="sub">Nenhum aparelho encontrado.</div>}

        {(lista || []).map((s) => {
          const d = descreve(s.user_agent)
          return (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid var(--line)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 14 }}>{d.nome}</b>
                {s.atual && <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 800, letterSpacing: .4, padding: '2px 7px', borderRadius: 99, border: '1px solid var(--line)', verticalAlign: 1 }}>ESTE APARELHO</span>}
                <div className="sub" style={{ fontSize: 12.5 }}>
                  {s.atual ? 'Em uso agora' : 'Último uso ' + quando(s.ultimo_uso)}{s.ip ? ' · IP ' + s.ip : ''}
                </div>
                <div className="sub" style={{ fontSize: 12 }}>Entrou em {quando(s.criado_em)}</div>
              </div>
              {!s.atual && <button className="btn sec peq" disabled={ocupado} onClick={() => desconectar(s)} aria-label={'Desconectar ' + d.nome}>Desconectar</button>}
            </div>
          )
        })}

        <div className="acoes" style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" disabled={ocupado || !outras.length} onClick={sairDosOutros}>Sair de todos os outros aparelhos</button>
          <button className="btn sec" disabled={ocupado} onClick={sairDeTodos}>Sair de todos, inclusive este</button>
        </div>
      </div>
    </>
  )
}
