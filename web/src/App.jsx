import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useSessao } from './sessao'
import { iniciais } from './util'
import Login from './paginas/Login'
import Pendente from './paginas/Pendente'
import Inicio from './paginas/Inicio'
import Agenda from './paginas/Agenda'
import Clientes from './paginas/Clientes'
import Backups from './paginas/Backups'
import Tarefas from './paginas/Tarefas'
import Equipe from './paginas/Equipe'
import Telao from './paginas/Telao'

function Layout({ children }) {
  const { perfil, admin, sair } = useSessao()
  return (
    <div className="app">
      <aside className="lado">
        <div className="marca"><i>S</i><div><b>Solaira Hub</b><div className="sub">Solaira AudioVisual</div></div></div>
        <NavLink className="nav" to="/" end>Início</NavLink>
        <NavLink className="nav" to="/agenda">Agenda</NavLink>
        <NavLink className="nav" to="/tarefas">Tarefas</NavLink>
        <NavLink className="nav" to="/backups">Backups e cartões</NavLink>
        <NavLink className="nav" to="/clientes">Clientes</NavLink>
        <NavLink className="nav" to="/telao">Modo telão</NavLink>
        {admin && <><div className="secao">SÓ ADMIN</div><NavLink className="nav" to="/equipe">Equipe e acessos</NavLink></>}
        <div className="usuario">
          <span className="av" style={{ background: perfil?.cor || '#F2994A' }}>{iniciais(perfil?.nome)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontSize: 13 }}>{perfil?.nome}</b>
            <div className="sub" style={{ fontSize: 11.5 }}>{admin ? 'Administrador' : perfil?.funcao || 'Equipe'}</div>
          </div>
          <button className="btn sec peq" onClick={sair}>Sair</button>
        </div>
      </aside>
      <main className="conteudo">{children}</main>
    </div>
  )
}

export default function App() {
  const { sessao, carregando, equipe, admin } = useSessao()

  if (carregando) return <div className="centro"><div className="sub">Carregando…</div></div>
  if (!sessao) return <Login />
  if (!equipe) return <Pendente />

  return (
    <Routes>
      <Route path="/telao" element={<Telao />} />
      <Route path="*" element={
        <Layout>
          <Routes>
            <Route path="/" element={<Inicio />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/tarefas" element={<Tarefas />} />
            <Route path="/backups" element={<Backups />} />
            <Route path="/clientes" element={<Clientes />} />
            <Route path="/equipe" element={admin ? <Equipe /> : <Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Layout>
      } />
    </Routes>
  )
}
