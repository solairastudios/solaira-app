import { supabase } from '../supabase'
import { useDados } from '../dados'
import { useSessao } from '../sessao'
import { iniciais } from '../util'
import Campanhas from '../componentes/Portal'
import PortalTeatro from '../componentes/PortalTeatro'
import BotaoTema from '../componentes/Tema'
import { AvisosAoVivo, BotaoAvisos } from '../componentes/Notificacoes'

// Tela inteira do cliente: só o que é dele, sem o menu interno do Hub
export default function PortalCliente({ verComoId, onSairVer }) {
  const { perfil, sair } = useSessao()
  const cid = verComoId || perfil?.cliente_id
  const cli = (useDados(() => supabase.from('clientes').select('id,nome,logo_url,marcas,portal_local').eq('id', cid || '00000000-0000-0000-0000-000000000000'), ['clientes'], [cid]).dados || [])[0]
  const equipe = useDados(() => supabase.from('portal_equipe').select('*').eq('ativo', true).order('ordem').order('nome'), ['portal_equipe']).dados || []
  const primeiro = (perfil?.nome || '').split(' ')[0]
  const hora = new Date().getHours()
  const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'

  return (
    <div className="pt-pagina">
      {verComoId && <div className="faixa-simulacao"><span>👁 Vendo como {cli?.nome || 'o cliente'} vê o portal · nada aqui pode ser alterado</span><button className="btn peq" onClick={onSairVer}>Sair</button></div>}
      <header className="pt-topo">
        <div className="pt-marca"><i>S</i><div><b>{cli?.portal_local ? 'Solaira Audiovisual' : 'Solaira Studios'}</b><span>{cli?.portal_local ? 'Portal do Teatro' : 'Portal do cliente'}</span></div></div>
        <div className="pt-usuario">
          <span className="pt-nome">{verComoId ? 'Visitante' : perfil?.nome}</span>
          <BotaoAvisos />
          <BotaoTema />
          {verComoId ? <button className="btn sec peq" onClick={onSairVer}>Voltar ao app</button> : <button className="btn sec peq" onClick={sair}>Sair</button>}
        </div>
      </header>

      <main className="pt-conteudo">
        {cli?.portal_local ? <PortalTeatro clienteId={cid} previa={!!verComoId} /> : <>
        <section className="pt-hero">
          <div className="pt-hero-texto">
            {cli?.logo_url && <img className="pt-hero-logo" src={cli.logo_url} alt={'Logo ' + cli.nome} />}
            <div className="pt-rotulo">{saudacao}{primeiro ? `, ${primeiro}` : ''}</div>
            <h1>{cli?.nome || 'Seu portal'}</h1>
            {!!(cli?.marcas || []).length && <div className="pt-hero-marcas">{cli.marcas.join('  ·  ')}</div>}
            <p>Tudo o que estamos criando para a sua marca, em um só lugar: estratégia, gravações, entregas e o canal direto com a nossa equipe.</p>
          </div>
          {!!equipe.length && (
            <div className="pt-time">
              <div className="pt-rotulo">Sua equipe na Solaira</div>
              <div className="pt-time-lista">
                {equipe.map((p) => (
                  <div key={p.id} className="pt-pessoa"><span className="pt-pessoa-av">{iniciais(p.nome)}</span><div><b>{p.nome}</b><small>{p.funcao}</small></div></div>
                ))}
              </div>
            </div>
          )}
        </section>

        {cid ? <Campanhas clienteId={cid} modo="cliente" somenteLeitura={!!verComoId} /> : <div className="card vazio">Seu acesso ainda não está vinculado a uma empresa. Fale com a Solaira Studios.</div>}
        </>}
      </main>
      <AvisosAoVivo />
      <footer className="pt-rodape"><b>Solaira Studios</b> · Produção audiovisual · Volta Redonda, RJ</footer>
    </div>
  )
}
