import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSessao } from './sessao'
import { iniciais } from './util'
import Login from './paginas/Login'
import Pendente from './paginas/Pendente'
import Inicio from './paginas/Inicio'
import Agenda from './paginas/Agenda'
import Clientes from './paginas/Clientes'
import Backups from './paginas/Backups'
import Tarefas from './paginas/Tarefas'
import AvisoAcustica from './componentes/TermoAcustica'
import Seguranca from './paginas/Seguranca'
import EscolherHorario from './paginas/EscolherHorario'
import OrcamentoPublico from './paginas/OrcamentoPublico'
import Equipe from './paginas/Equipe'
import Telao from './paginas/Telao'
import Orcamentos from './paginas/Orcamentos'
import Financeiro from './paginas/Financeiro'
import Fornecedores from './paginas/Fornecedores'
import Faturas from './paginas/Faturas'
import UsoEstudio from './paginas/UsoEstudio'
import Adicionais from './paginas/Adicionais'
import EmpresaParceiro from './paginas/EmpresaParceiro'
import Parceiro from './paginas/Parceiro'
import HistoricoPagina from './paginas/HistoricoPagina'
import Resumo from './paginas/Resumo'
import Busca from './componentes/Busca'
import { BotaoCampo } from './componentes/Campo'
import Online from './componentes/Online'
import BotaoTema from './componentes/Tema'
import { AvisosAoVivo, BotaoAvisos } from './componentes/Notificacoes'
import ChatPainel, { BotaoChat } from './componentes/Chat'
import { BotaoDespesa } from './componentes/Despesa'
import Equipamentos from './paginas/Equipamentos'
import PosProducao from './paginas/PosProducao'
import ClientePagina from './paginas/ClientePagina'
import VerCliente from './paginas/VerCliente'
import PortalCliente from './paginas/PortalCliente'

const PAPEL = { admin: 'Administrador', financeiro: 'Gestão', equipe: 'Equipe', telao: 'Telão', parceiro: 'Parceiro', cliente: 'Cliente' }

function FaixaSimulacao() {
  const { simulando, pararSimulacao } = useSessao()
  if (!simulando) return null
  return (
    <div className="faixa-simulacao">
      <span>Vendo como <b>{simulando.nome}</b> · {PAPEL[simulando.papel] || simulando.papel}. É só uma simulação: nada que você fizer aqui é salvo.</span>
      <button className="btn peq" onClick={pararSimulacao}>Voltar para mim</button>
    </div>
  )
}

function Layout({ children }) {
  const { perfil, admin, gestao, parceiro, sair } = useSessao()
  return (
    <div className="app">
      <aside className="lado">
        <div className="marca"><i>S</i><div style={{ flex: 1, minWidth: 0 }}><b>Solaira App</b></div></div>
        <div className="tema-movel"><BotaoAvisos /><BotaoChat /><BotaoTema /></div>
        <div className="atalhos"><Busca />{!parceiro && <BotaoCampo lateral />}</div>
        <div className="atalhos atalhos-2"><BotaoAvisos /><BotaoChat /><BotaoTema /></div>
        {gestao && <div className="atalhos atalhos-2"><BotaoDespesa lateral /></div>}
        {parceiro ? <>
          <NavLink className="nav" to="/agendamentos">Agendamentos</NavLink>
          <NavLink className="nav" to="/equipamentos">Equipamentos</NavLink>
          <NavLink className="nav" to="/demandas">Minhas demandas</NavLink>
        </> : <>
        <NavLink className="nav" to="/" end>Dashboard</NavLink>
        <NavLink className="nav" to="/agendamentos">Agendamentos</NavLink>
        <NavLink className="nav" to="/pos-producao">Pós-produção</NavLink>
        <NavLink className="nav" to="/tarefas">{gestao ? 'Tarefas' : 'Minhas tarefas'}</NavLink>
        <NavLink className="nav" to="/backups">Backups e cartões</NavLink>
        <NavLink className="nav" to="/equipamentos">Equipamentos</NavLink>
        <NavLink className="nav" to="/resumo">Resumo do mês</NavLink>
        </>}
        {gestao && <>
          <div className="secao">GESTÃO</div>
          <NavLink className="nav" to="/clientes">Clientes</NavLink>
          <NavLink className="nav" to="/orcamentos">Orçamentos</NavLink>
          {admin && <NavLink className="nav" to="/financeiro">Financeiro</NavLink>}
          <NavLink className="nav" to="/fornecedores">Fornecedores e despesas</NavLink>
          <NavLink className="nav" to="/uso">Uso do estúdio</NavLink>
          <NavLink className="nav" to="/adicionais">Adicionais</NavLink>
          <NavLink className="nav" to="/faturas">Faturas de parceiros</NavLink>
          <NavLink className="nav" to="/historico">Histórico</NavLink>
          <NavLink className="nav" to="/telao">Modo telão</NavLink>
        </>}
        {admin && <><div className="secao">ADMIN</div><NavLink className="nav" to="/equipe">Equipe e acessos</NavLink></>}
        {!parceiro && <Online />}
        <NavLink className="nav" to="/seguranca">Segurança</NavLink>
        <div className="usuario">
          <span className="av" style={{ background: perfil?.cor || 'var(--ink)' }}>{iniciais(perfil?.nome)}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontSize: 13 }}>{perfil?.nome}</b>
            <div className="sub" style={{ fontSize: 11.5 }}>{parceiro ? (perfil?.empresa || 'Parceiro') : (perfil?.funcao || PAPEL[perfil?.papel])}</div>
          </div>
          <button className="btn sec peq" onClick={sair}>Sair</button>
        </div>
      </aside>
      {!parceiro && <BotaoCampo flutuante />}
      <Busca flutuante />
      <main className="conteudo">{parceiro && <AvisoAcustica />}{children}</main>
      <AvisosAoVivo />
      {!parceiro && <ChatPainel />}
    </div>
  )
}

export default function App() {
  const { sessao, carregando, equipe, admin, gestao, parceiro, cliente, simulando, perfil, parceriaAte, sair } = useSessao()
  const verClientes = gestao
  const local = useLocation()

  if (local.pathname.startsWith('/orcamento/')) return <Routes><Route path="/orcamento/:token" element={<OrcamentoPublico />} /></Routes> // link público, sem login
  if (local.pathname.startsWith('/horarios/')) return <Routes><Route path="/horarios/:token" element={<EscolherHorario />} /></Routes> // link público, sem login
  if (carregando) return <div className="centro"><div className="sub">Carregando…</div></div>
  if (!sessao) return <Login />
  if (cliente) return <><FaixaSimulacao /><PortalCliente /></>
  if (gestao && !simulando && local.pathname.startsWith('/ver-cliente/')) return <Routes><Route path="/ver-cliente/:id" element={<VerCliente />} /></Routes>
  if (!equipe && !parceiro) return simulando ? <><FaixaSimulacao /><div className="centro"><div className="sub">{simulando.nome} ainda está como “Pendente” e não vê nada do sistema.</div></div></> : <Pendente />

  if (parceiro && !simulando && !(perfil?.empresa || '').trim()) return <EmpresaParceiro />
  if (parceiro && !simulando && parceriaAte && new Date().toISOString().slice(0, 10) > parceriaAte) return (
    <div className="centro" style={{ padding: 16 }}><div className="card" style={{ width: 'min(480px, 100%)', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h1 style={{ margin: 0, fontSize: 22 }}>Parceria encerrada</h1>
      <div className="sub">A parceria de utilização do espaço da Solaira Audiovisual com {perfil?.empresa || 'a sua produtora'} terminou em {new Date(parceriaAte + 'T12:00').toLocaleDateString('pt-BR')}. Para conversar sobre uma nova parceria, fale com a Solaira.</div>
      <div className="acoes"><button className="btn sec" onClick={sair}>Sair</button></div>
    </div></div>
  )
  if (parceiro) return (
    <Layout>
      <FaixaSimulacao />
      <Routes>
        <Route path="/agendamentos" element={<Agenda />} />
        <Route path="/equipamentos" element={<Equipamentos />} />
        <Route path="/demandas" element={<Parceiro />} />
        <Route path="/seguranca" element={<Seguranca />} />
        <Route path="*" element={<Navigate to="/agendamentos" />} />
      </Routes>
    </Layout>
  )

  return (
    <Routes>
      <Route path="/telao" element={<Telao />} />
      <Route path="*" element={
        <Layout>
          <FaixaSimulacao />
          <Routes>
            <Route path="/" element={<Inicio />} />
            <Route path="/agendamentos" element={<Agenda />} />
            <Route path="/agenda" element={<Navigate to="/agendamentos" />} />
            <Route path="/tarefas" element={<Tarefas />} />
            <Route path="/backups" element={<Backups />} />
            <Route path="/resumo" element={<Resumo />} />
            <Route path="/pos-producao" element={<PosProducao />} />
            <Route path="/equipamentos" element={<Equipamentos />} />
            <Route path="/clientes" element={verClientes ? <Clientes /> : <Navigate to="/" />} />
            <Route path="/clientes/:id" element={verClientes ? <ClientePagina /> : <Navigate to="/" />} />
            <Route path="/orcamentos" element={gestao ? <Orcamentos /> : <Navigate to="/" />} />
            <Route path="/financeiro" element={admin ? <Financeiro /> : <Navigate to="/" />} />
            <Route path="/fornecedores" element={gestao ? <Fornecedores /> : <Navigate to="/" />} />
            <Route path="/faturas" element={gestao ? <Faturas /> : <Navigate to="/" />} />
            <Route path="/uso" element={gestao ? <UsoEstudio /> : <Navigate to="/" />} />
            <Route path="/adicionais" element={gestao ? <Adicionais /> : <Navigate to="/" />} />
            <Route path="/historico" element={gestao ? <HistoricoPagina /> : <Navigate to="/" />} />
            <Route path="/seguranca" element={<Seguranca />} />
            <Route path="/equipe" element={admin ? <Equipe /> : <Navigate to="/" />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Layout>
      } />
    </Routes>
  )
}
