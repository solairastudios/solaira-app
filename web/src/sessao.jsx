import { createContext, useContext, useEffect, useState } from 'react'
import { supabase, simulacao } from './supabase'

const Ctx = createContext(null)

export function SessaoProvider({ children }) {
  const [sessao, setSessao] = useState(undefined)
  const [perfil, setPerfil] = useState(null)
  const [comoPerfil, setComoPerfil] = useState(null) // "ver como" (só para admin)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const [parceriaAte, setParceriaAte] = useState(null)
  useEffect(() => {
    if (perfil?.papel !== 'parceiro') { setParceriaAte(null); return }
    supabase.rpc('minha_parceria').then(({ data }) => setParceriaAte(data || null))
  }, [perfil?.id, perfil?.papel])
  useEffect(() => {
    if (!sessao) { setPerfil(null); return }
    supabase.from('perfis').select('*').eq('id', sessao.user.id).single()
      .then(({ data }) => setPerfil(data))
  }, [sessao])

  const realAdmin = perfil?.papel === 'admin'
  const visto = realAdmin && comoPerfil ? comoPerfil : perfil
  simulacao.ativa = !!(realAdmin && comoPerfil)
  const papel = visto?.papel
  const valor = {
    sessao,
    perfil: visto,
    perfilReal: perfil,
    parceriaAte,
    simulando: simulacao.ativa ? comoPerfil : null,
    verComo: (p) => { if (realAdmin) setComoPerfil(p && p.id !== perfil.id ? p : null) },
    pararSimulacao: () => setComoPerfil(null),
    carregando: sessao === undefined || (sessao && !perfil),
    admin: papel === 'admin',
    gestao: ['financeiro', 'admin'].includes(papel),
    equipe: ['equipe', 'financeiro', 'admin', 'telao'].includes(papel),
    parceiro: papel === 'parceiro',
    cliente: papel === 'cliente',
    sair: () => { setComoPerfil(null); return supabase.auth.signOut({ scope: 'local' }) }, // sai só deste aparelho; o celular e o PC continuam cada um com sua sessão
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useSessao = () => useContext(Ctx)
