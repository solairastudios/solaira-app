import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const Ctx = createContext(null)

export function SessaoProvider({ children }) {
  const [sessao, setSessao] = useState(undefined)
  const [perfil, setPerfil] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!sessao) { setPerfil(null); return }
    supabase.from('perfis').select('*').eq('id', sessao.user.id).single()
      .then(({ data }) => setPerfil(data))
  }, [sessao])

  const papel = perfil?.papel
  const valor = {
    sessao,
    perfil,
    carregando: sessao === undefined || (sessao && !perfil),
    admin: papel === 'admin',
    gestao: ['financeiro', 'admin'].includes(papel),
    equipe: ['equipe', 'financeiro', 'admin', 'telao'].includes(papel),
    parceiro: papel === 'parceiro',
    cliente: papel === 'cliente',
    sair: () => supabase.auth.signOut({ scope: 'local' }), // sai só deste aparelho; o celular e o PC continuam cada um com sua sessão
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useSessao = () => useContext(Ctx)
