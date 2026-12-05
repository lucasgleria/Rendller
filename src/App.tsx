import { useEffect, useMemo, useState } from 'react';
import { useDados } from './armazenamento';
import { useCdiOnline } from './cdiOnline';
import { rotuloSync } from './components/CartaoSincronizacao';
import { NovaSenhaConta } from './components/ContaForms';
import { confirmarRecuperacao, contaDisponivel, ErroRecuperacao, recuperacaoNaUrl, urlSemRecuperacao } from './conta';
import { montarLinhas } from './domain/carteira';
import { hojeISO } from './domain/datas';
import Aportes from './pages/Aportes';
import Instituicoes from './pages/Instituicoes';
import Painel from './pages/Painel';
import Parametros from './pages/Parametros';
import Simulador from './pages/Simulador';
import { useSincronizacao } from './sincronizacao';

const PAGINAS = ['Painel', 'Aportes', 'Instituições', 'Simulador', 'Parâmetros'] as const;
export type Pagina = (typeof PAGINAS)[number];

function paginaInicial(): Pagina {
  const h = decodeURIComponent(location.hash.slice(1));
  return (PAGINAS as readonly string[]).includes(h) ? (h as Pagina) : 'Painel';
}

export default function App() {
  const { dados, atualizar, atualizarAuto, substituir, erroGravacao, podeGravar, carga, aviso } = useDados();
  const [pagina, setPagina] = useState<Pagina>(paginaInicial);
  const [menuAberto, setMenuAberto] = useState(false);
  // link de "esqueci a senha" da conta: /?token_hash=…&type=recovery (ou um link vencido)
  const [recuperacao] = useState(() => (contaDisponivel() ? recuperacaoNaUrl(location.search, location.hash) : null));
  const [recuperando, setRecuperando] = useState<'verificando' | 'pronto' | 'erro' | 'sem-rede' | null>(() =>
    recuperacao ? (recuperacao.tipo === 'token' ? 'verificando' : 'erro') : null,
  );
  useEffect(() => {
    if (!recuperacao) return;
    const limpar = () => history.replaceState(null, '', urlSemRecuperacao(location.href)); // nada de token no histórico
    if (recuperacao.tipo === 'erro') return limpar();
    confirmarRecuperacao(recuperacao.tokenHash)
      .then(() => (limpar(), setRecuperando('pronto')))
      .catch((e: unknown) => {
        // sem rede o link ainda vale: a URL fica como está para o usuário reabrir
        if (e instanceof ErroRecuperacao && e.tipo === 'rede') return setRecuperando('sem-rede');
        limpar();
        setRecuperando('erro');
      });
  }, [recuperacao]);
  const hoje = hojeISO();
  const linhas = useMemo(() => montarLinhas(dados.aportes, hoje, dados.parametros), [dados, hoje]);
  const { estadoCdi, atualizarCdi } = useCdiOnline(dados, atualizarAuto, hoje);
  const sincronizacao = useSincronizacao(dados, substituir, carga, podeGravar);
  const { sync } = sincronizacao;

  // menu do celular: fecha com Esc
  useEffect(() => {
    if (!menuAberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && setMenuAberto(false);
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [menuAberto]);

  const ir = (p: Pagina) => {
    setMenuAberto(false);
    setPagina(p);
    history.replaceState(null, '', `#${p}`);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <header className="topo">
        <div className="topo-inner">
          <div className="marca">
            <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden>
              <rect width="32" height="32" rx="8" fill="var(--accent)" />
              <path d="M8 22l6-6 4 4 6-8" stroke="var(--accent-text)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Rendller <span>controle de renda fixa</span>
          </div>
          <nav id="menu-principal" className={`nav${menuAberto ? ' aberto' : ''}`}>
            {PAGINAS.map((p) => (
              <button key={p} aria-current={p === pagina ? 'page' : undefined} onClick={() => ir(p)}>
                {p}
              </button>
            ))}
          </nav>
          {sync.ativo && (
            <button className={`sync-estado s-${sync.status}`} onClick={() => ir('Parâmetros')} title="Sincronização entre aparelhos">
              {rotuloSync(sync.status)}
            </button>
          )}
          <button
            className="menu-btn"
            aria-label={menuAberto ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={menuAberto}
            aria-controls="menu-principal"
            onClick={() => setMenuAberto((a) => !a)}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
              {menuAberto ? (
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </header>
      <main>
        {recuperando ? <NovaSenhaConta estado={recuperando} aoTerminar={() => setRecuperando(null)} /> : null}
        {aviso ? <div className="aviso vermelho">{aviso}</div> : null}
        {erroGravacao && <div className="aviso vermelho">Não consegui salvar neste navegador (modo privado ou armazenamento cheio). Exporte um backup em Parâmetros.</div>}
        {pagina === 'Painel' && <Painel linhas={linhas} parametros={dados.parametros} hoje={hoje} ir={ir} estadoCdi={estadoCdi} />}
        {pagina === 'Aportes' && <Aportes linhas={linhas} parametros={dados.parametros} hoje={hoje} atualizar={atualizar} />}
        {pagina === 'Instituições' && <Instituicoes linhas={linhas} parametros={dados.parametros} />}
        {pagina === 'Simulador' && <Simulador parametros={dados.parametros} linhas={linhas} hoje={hoje} />}
        {pagina === 'Parâmetros' && <Parametros dados={dados} atualizar={atualizar} substituir={substituir} hoje={hoje} estadoCdi={estadoCdi} atualizarCdi={atualizarCdi} sincronizacao={sincronizacao} />}
        <p className="rodape">
          Rendimento já decorrido usa o CDI realizado publicado pelo Banco Central; valores futuros são estimativas com o CDI de projeção e não garantem rentabilidade. {sync.ativo ? 'Dados sincronizados entre aparelhos, criptografados com a sua frase-senha.' : 'Seus dados ficam apenas neste navegador.'}
        </p>
        <p className="rodape apoio">
          Gostou do Rendller? <a href="https://buymeacoffee.com/lucasleria" target="_blank" rel="noopener noreferrer">Me pague um café</a>.
        </p>
      </main>
    </>
  );
}
