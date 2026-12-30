// ViewModel do cofre (Vitor, 07/10/2026: "algo como a criptografia do WhatsApp"): em que pé está o cofre para quem está
// usando — ainda não existe (criar), este navegador não tem chave (pedir acesso), pediu e espera, ou aberto — e as ações:
// criar (gera o código de recuperação), pedir acesso, recuperar pelo código, liberar e recusar pedidos, tirar o acesso
// (troca a chave do cofre e gera um código novo), um código de recuperação novo, ler e gravar os segredos de uma empresa.
// A chave do cofre aberta fica só na memória desta aba (todas as telas usam a mesma). Cada login guarda o último acesso
// (26/10/2026: "quero que apareça o IP", e a cidade): ao abrir o cofre (uma vez por aba) e ao pedir acesso, o IP público e
// a cidade dele, o navegador e o sistema e quando. O acesso tirado fica tirado até alguém liberar de novo (o dono, 30/12/2026): a
// marca é da pessoa inteira, a aba aberta dela fecha, o pedido sozinho não sai e o código de recuperação só vale se mais ninguém abre.
import { cofre as c, formatos, usuarios } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { guardarChavePrivada, idDaChave, lerChavePrivada } from '../../dados/chaveLocal';
import { ondeEstou } from '../../dados/rede';
import { useAcesso, useCofreRepo } from '../../dados/repo';
import type { RepoCofre } from '../../dados/cofre';
import { imprimirCodigoDoCofre } from './imprimirCodigo';
import { modoDesenvolvedor } from '../../../../comum/modoDesenvolvedor';

/** No modo desenvolvedor nada vai para o banco: o cofre não grava (Vitor, 07/10/2026: criou o cofre no modo e não abriu). */
const AVISO_DEV = 'Modo desenvolvedor ligado: o cofre não salva nada. Desligue no avatar › Modo desenvolvedor para usar o cofre.';

// a chave aberta é de quem abriu (trocou de pessoa na mesma aba: fecha)
let aberta: { versao: number; chave: CryptoKey; dono: string } | null = null;
let verAberta = 0;
const ouvintes = new Set<() => void>();
function abrirCom(v: { versao: number; chave: CryptoKey; dono: string } | null) { aberta = v; verAberta++; for (const f of ouvintes) f(); }
const assinarAberta = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

/** De onde este navegador entra: o IP público e a cidade (vazios se a consulta falhar), o navegador e o sistema, e agora. */
async function acessoDaqui(): Promise<c.AcessoDoLogin> {
  const { ip, cidade } = await ondeEstou();
  return { em: new Date().toISOString(), ip, ...(cidade ? { cidade } : {}), navegador: c.navegadorDoUserAgent(navigator.userAgent) };
}
// o acesso de cada login vai uma vez por aba (abrir o cofre de novo na mesma aba não grava de novo)
const marcados = new Set<string>();
// o pedido sozinho sai uma vez por chave nesta aba
const PEDIU_SOZINHO = new Set<string>();
// criar, recuperar e resetar gravam em partes (a configuração chega antes da cópia): enquanto correm, em qualquer tela desta aba,
// o pedido sozinho não sai; e o par que alguma delas gerou vale mais que o de um pedido sozinho ainda no meio
let emTroca = 0;
let paresFeitos = 0;
async function semPedirSozinho(f: () => Promise<void>) {
  emTroca++;
  try { await f(); } finally { emTroca--; abrirCom(aberta); }
}
function marcarAcesso(repo: RepoCofre, id: string) {
  if (marcados.has(id) || modoDesenvolvedor()) return;
  marcados.add(id);
  void acessoDaqui().then(a => repo.marcarAcesso(id, a)).catch(() => { /* sem o IP desta vez: fica o anterior */ });
}

export type EstadoDoCofre = 'carregando' | 'erro' | 'novo' | 'sem-chave' | 'aguardando' | 'tirado' | 'aberto';

export function useCofre() {
  const repo = useCofreRepo();
  const equipe = useAcesso().equipe();
  useSyncExternalStore(assinarAberta, () => verAberta, () => verAberta);
  const { toast, modal } = useRetorno();
  const eu = repo.eu();
  const id = eu ? idDaChave(eu.uid) : '';
  const carregado = repo.carregado();
  const config = repo.config();
  const pessoas = repo.pessoas();
  const tirados = repo.tirados();
  const minha = pessoas.find(p => p.id === id) || null;
  const meuTirado = id ? c.acessoTirado(id, tirados) : null;
  const tirado = !!meuTirado;
  /** quem tem acesso: a cópia na versão atual, sem a marca de tirado */
  const comAcesso = pessoas.filter(p => p.trancada && p.versao === config?.versao && !c.acessoTirado(p.id, tirados));
  // ninguém trancado para fora: sem mais ninguém ativo da equipe com o cofre, o código volta a valer para quem foi tirado
  // (a lista da equipe que não veio, vazia, não prova que não há ninguém)
  const outroAbre = !equipe.carregada || !equipe.lista.length || comAcesso.some(p => equipe.lista.some(x => x.ativo && x.uid === c.uidDoLogin(p.id)));
  const podeUsarCodigo = !tirado || !outroAbre;
  // a chave privada lida é a desta pessoa (trocou de pessoa na mesma aba: lê de novo); null = ainda não leu
  const [privada, setPrivada] = useState<{ id: string; tem: boolean } | null>(null);
  const temPrivada = privada?.id === id ? privada.tem : null;
  // a cópia que não abriu com a chave deste navegador (outra cópia que chegue é tentada de novo)
  const [naoAbriu, setNaoAbriu] = useState('');
  const copia = minha?.trancada && minha.versao === config?.versao ? id + '|' + minha.versao + '|' + minha.trancada : '';
  const [ocupado, setOcupado] = useState(false);

  // o acesso foi tirado com a aba aberta: a chave sai da memória; liberado de novo, o pedido sozinho pode sair outra vez
  useEffect(() => {
    if (!tirado) return;
    PEDIU_SOZINHO.delete(id);
    if (aberta?.dono === id) abrirCom(null);
  }, [tirado, id]);

  // abre sozinho: a chave privada deste navegador destranca a cópia desta pessoa
  useEffect(() => {
    if (!id) return;
    let vale = true;
    void lerChavePrivada(id).then(async k => {
      if (!vale) return;
      setPrivada({ id, tem: !!k });
      if (k && !tirado && config && minha?.trancada && minha.versao === config.versao && (aberta?.versao !== config.versao || aberta.dono !== id)) {
        let chave: CryptoKey;
        // a cópia não é desta chave: só aí pede de novo
        try { chave = await c.destrancar(minha.trancada, k); } catch { if (vale) setNaoAbriu(copia); return; }
        if (!vale) return;
        abrirCom({ versao: config.versao, chave, dono: id });
        marcarAcesso(repo, id);
      }
    });
    return () => { vale = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, minha?.trancada, minha?.versao, config?.versao, tirado]);

  const estado: EstadoDoCofre = !carregado ? 'carregando' : repo.erro() ? 'erro' : !config ? 'novo' : tirado ? 'tirado'
    : aberta && aberta.versao === config.versao && aberta.dono === id ? 'aberto'
      : !id ? 'sem-chave' : temPrivada === null ? 'carregando'
        // sem a chave neste navegador ou sem o registro da pessoa: pede; com os dois, a cópia boa ainda está abrindo, a que falhou pede
        // de novo, e sem cópia (ou com a de uma versão velha) é só esperar a liberação: a chave que funciona nunca é trocada
        : !temPrivada || !minha ? 'sem-chave' : !copia ? 'aguardando' : copia === naoAbriu ? 'sem-chave' : 'carregando';
  const trocando = emTroca > 0;

  // o pedido sozinho (Vitor, 19/11/2026: "libere para todos os usuarios do nads o acesso as senhas, sem pedir permissao"; "Liberar
  // sozinho"): sem a chave neste navegador, o pedido sai na hora, sem o botão; quem já tem o cofre aberto em qualquer aba libera
  // sozinho (dados/cofreSozinho.firestore.ts) e o cofre abre aqui quando a cópia chega
  useEffect(() => {
    if (estado !== 'sem-chave' || temPrivada === null || emTroca > 0 || !eu || !id || PEDIU_SOZINHO.has(id) || modoDesenvolvedor() || repo.exemplos) return;
    PEDIU_SOZINHO.add(id);
    void (async () => {
      try {
        // a pessoa abriu com o código (ou criou o cofre) no meio: a chave dela fica
        const antes = paresFeitos;
        const par = await c.novoParDaPessoa();
        if (paresFeitos !== antes) return;
        await guardarChavePrivada(id, par.privada);
        const ultimoAcesso = await acessoDaqui();
        if (paresFeitos !== antes || c.acessoTirado(id, repo.tirados())) return;
        await repo.registrarChave({ id, nome: eu.nome, publica: par.publica, criadaEm: new Date().toISOString(), ultimoAcesso });
        setPrivada({ id, tem: true });
      } catch { PEDIU_SOZINHO.delete(id); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, temPrivada, id, trocando]);

  /** mostra o código até a pessoa dizer que guardou (obrigatória: sem ×, Esc nem clique fora, que respondiam Imprimir); o
   *  Imprimir abre a folha para imprimir e volta para cá */
  async function mostrarCodigo(codigo: string, titulo: string) {
    for (;;) {
      const r = await modal<'imprimir' | 'guardei'>({ obrigatoria: true, icone: 'lock', titulo, texto: codigo + ' — guarde fora do sistema (impresso). É a única forma de abrir o cofre se todos perderem o acesso.',
        botoes: [{ rotulo: 'Imprimir', valor: 'imprimir', variante: 'btn-outline' }, { rotulo: 'Guardei o código', valor: 'guardei', variante: 'btn-primary' }] });
      if (r !== 'imprimir') return;
      if (!imprimirCodigoDoCofre(codigo, titulo)) toast('O navegador bloqueou a janela de impressão: libere as janelas deste site.');
    }
  }
  async function tentar(f: () => Promise<void>) {
    if (ocupado) return;
    if (modoDesenvolvedor()) { toast(AVISO_DEV); return; }
    setOcupado(true);
    try { await f(); } catch (e) { toast('Não consegui: ' + (e instanceof Error ? e.message : String(e))); } finally { setOcupado(false); }
  }
  async function minhaChaveNova() {
    paresFeitos++;
    const par = await c.novoParDaPessoa();
    await guardarChavePrivada(id, par.privada);
    return par;
  }
  const agora = () => new Date().toISOString();
  /** a marca e as chaves que saem com ela: a pessoa inteira, ou só um login */
  const tirar = (p: c.ChaveDaPessoa, tirado: c.AcessoTirado['tirado'], por: string) => {
    const uid = c.uidDoLogin(p.id);
    return repo.tirar({ alvo: tirado === 'pessoa' ? uid : p.id, tirado, nome: p.nome, ...(tirado === 'login' && p.ultimoAcesso ? { navegador: p.ultimoAcesso.navegador } : {}), tiradoPor: por, tiradoEm: agora() },
      tirado === 'pessoa' ? repo.pessoas().filter(x => c.uidDoLogin(x.id) === uid).map(x => x.id) : [p.id]);
  };

  return {
    estado,
    /** por que não dá para abrir uma empresa (13/10/2026: "quem não tem acesso ao cofre não pode nem abrir, deve bloquear
     *  ao clicar"); null = pode abrir */
    bloqueio: estado === 'aberto' ? null : estado === 'carregando' ? 'O cofre ainda está abrindo.' : estado === 'novo' ? 'O cofre ainda não foi criado.'
      : estado === 'aguardando' ? 'O cofre está liberando o seu acesso: abre sozinho assim que alguém com acesso estiver no nads.'
        : estado === 'tirado' ? 'O seu acesso ao cofre foi tirado: alguém com acesso libera de novo em Senhas › Acesso.'
        : estado === 'erro' ? 'O cofre não abriu. Tente de novo em instantes.' : 'O cofre está pedindo o seu acesso: abre sozinho em instantes.',
    ocupado,
    /** o modo desenvolvedor está ligado (o cofre não grava) */
    dev: modoDesenvolvedor(),
    avisoDev: AVISO_DEV,
    exemplos: repo.exemplos,
    erro: repo.erro(),
    eu: eu?.nome || '',
    meuId: id,
    /** a foto de perfil (ou as iniciais) de quem é da equipe, para pôr antes do nome */
    fotoDe: (nome: string) => ({ foto: equipe.lista.find(p => p.nome.trim().toLowerCase() === nome.trim().toLowerCase())?.fotoPerfil || null, iniciais: usuarios.iniciais(nome) }),
    /** quando o código de recuperação foi gerado e por quem criou o cofre */
    criadoEm: config?.criadoEm || '', criadoPor: config?.criadoPor || '',
    /** quem tem acesso (a cópia na versão atual) e os pedidos (sem cópia, ou de uma chave antiga) */
    comAcesso,
    pedidos: pessoas.filter(p => (!p.trancada || p.versao !== config?.versao) && !c.acessoTirado(p.id, tirados)),
    /** de quem o acesso foi tirado (o mais recente em cima), e se esta pessoa pode usar o código de recuperação */
    tirados: [...tirados].sort((a, b) => b.tiradoEm.localeCompare(a.tiradoEm)),
    podeUsarCodigo,
    itens: repo.itens(),
    criar: () => tentar(async () => {
      if (!eu) return;
      const codigo = c.novoCodigoDeRecuperacao();
      await semPedirSozinho(async () => {
        const chave = await c.novaChaveDoCofre();
        const par = await minhaChaveNova();
        await repo.criar(
          { versao: 1, criadoEm: agora(), criadoPor: eu.nome, recuperacao: await c.trancarComCodigo(chave, codigo) },
          { id, nome: eu.nome, publica: par.publica, criadaEm: agora(), trancada: await c.trancarPara(chave, par.publica), versao: 1, liberadoPor: eu.nome, liberadoEm: agora() },
        );
        setPrivada({ id, tem: true });
        abrirCom({ versao: 1, chave, dono: id });
        marcarAcesso(repo, id);
      });
      await mostrarCodigo(codigo, 'Cofre criado: o código de recuperação');
    }),
    pedirAcesso: () => tentar(async () => {
      if (!eu || tirado) return;
      await semPedirSozinho(async () => {
        const par = await minhaChaveNova();
        // o pedido já leva de onde veio (quem libera vê o IP e o navegador)
        await repo.registrarChave({ id, nome: eu.nome, publica: par.publica, criadaEm: agora(), ultimoAcesso: await acessoDaqui() });
        setPrivada({ id, tem: true });
      });
      toast('Pedido enviado: alguém com acesso libera em Senhas › Acesso.');
    }),
    recuperar: (codigo: string) => tentar(async () => {
      if (!eu || !config) return;
      if (!podeUsarCodigo) { toast('O seu acesso foi tirado: peça a quem tem acesso para liberar de novo.'); return; }
      let chave: CryptoKey;
      try { chave = await c.destrancarComCodigo(config.recuperacao, codigo); } catch { toast('Código de recuperação errado.'); return; }
      await semPedirSozinho(async () => {
        const par = await minhaChaveNova();
        if (tirado) await repo.devolver([id, c.uidDoLogin(id)]);
        await repo.registrarChave({ id, nome: eu.nome, publica: par.publica, criadaEm: agora(), trancada: await c.trancarPara(chave, par.publica), versao: config.versao, liberadoPor: eu.nome + ' (código)', liberadoEm: agora() });
        setPrivada({ id, tem: true });
        abrirCom({ versao: config.versao, chave, dono: id });
        marcarAcesso(repo, id);
      });
    }),
    liberar: (p: c.ChaveDaPessoa) => tentar(async () => {
      if (!aberta || !config || !eu) return;
      await repo.liberar(p.id, await c.trancarPara(aberta.chave, p.publica), config.versao, eu.nome);
      toast(p.nome + ' liberado no cofre.');
    }),
    /** recusar também fica valendo: a pessoa que não tem outro login aberto, inteira; a que tem, só este login */
    recusar: (p: c.ChaveDaPessoa) => tentar(async () => {
      if (!aberta || !eu) return;
      const uid = c.uidDoLogin(p.id);
      await tirar(p, comAcesso.some(x => c.uidDoLogin(x.id) === uid) ? 'login' : 'pessoa', eu.nome);
      toast('Pedido recusado: fica sem acesso até alguém liberar de novo.');
    }),
    /** libera de novo quem teve o acesso tirado: sai a marca, o cofre da pessoa pede e abre sozinho */
    devolver: (t: c.AcessoTirado) => tentar(async () => {
      if (!aberta || !eu) return;
      await repo.devolver([t.alvo]);
      toast(t.nome + ' pode abrir o cofre de novo.');
    }),
    /** tira o acesso: de um colega, da pessoa inteira (todos os logins dela); de quem está usando, só de um outro login seu (ninguém
     *  se tranca para fora: quem tira continua com o cofre). Apaga as chaves e guarda a marca; o código de recuperação continua o mesmo (13/10/2026: "toda vez
     *  que revogo um acesso o código reseta?" — trocar a chave e o código fica no Resetar a chave e o código) */
    tirarAcesso: (p: c.ChaveDaPessoa) => tentar(async () => {
      if (!aberta || !config || !eu || p.id === id) return;
      const meuLogin = c.uidDoLogin(p.id) === c.uidDoLogin(id);
      const ok = await modal({ icone: 'alert', titulo: 'Tirar o acesso de ' + p.nome + '?', texto: (meuLogin ? 'Esse seu login deixa' : 'A pessoa deixa') + ' de abrir o cofre até alguém liberar de novo. O código de recuperação continua o mesmo; se precisar, use Resetar a chave e o código.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Tirar o acesso', valor: true, variante: 'btn-primary' }] });
      // com a janela aberta, o acesso de quem está tirando também pode ter saído
      if (!ok || c.acessoTirado(id, repo.tirados())) return;
      await tirar(p, meuLogin ? 'login' : 'pessoa', eu.nome);
      toast('Acesso tirado.');
    }),
    /** troca a chave do cofre (quem já saiu não abre mais nada, nem com uma cópia antiga) e sai um código de recuperação
     *  novo; quem tem acesso continua tendo */
    resetarTudo: () => tentar(async () => {
      if (!aberta || !config || !eu) return;
      const ok = await modal({ icone: 'alert', titulo: 'Resetar a chave e o código?', texto: 'O cofre troca de chave e sai um código de recuperação novo. O código impresso deixa de valer; quem tem acesso continua tendo.',
        botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Resetar', valor: true, variante: 'btn-primary' }] });
      // com a janela aberta, o acesso de quem reseta pode ter saído (30/12/2026)
      if (!ok || !aberta || c.acessoTirado(id, repo.tirados())) return;
      const nova = await c.novaChaveDoCofre();
      const versao = config.versao + 1;
      const itens: { id: string; doc: c.DocDoCofre }[] = [];
      for (const [k, d] of repo.itens()) {
        const segredos = await c.decifrar<c.SegredosDaEmpresa>(aberta.chave, d);
        itens.push({ id: k, doc: { ...d, ...(await c.cifrar(nova, segredos)), versao } });
      }
      // relido agora: quem foi tirado no meio não leva a chave nova
      const ficam = repo.pessoas().filter(x => x.trancada && x.versao === config.versao && !c.acessoTirado(x.id, repo.tirados()));
      const chaves = await Promise.all(ficam.map(async x => ({ id: x.id, trancada: await c.trancarPara(nova, x.publica) })));
      const codigo = c.novoCodigoDeRecuperacao();
      await semPedirSozinho(async () => {
        await repo.trocarChave({ ...config, versao, recuperacao: await c.trancarComCodigo(nova, codigo) }, chaves, itens);
        abrirCom({ versao, chave: nova, dono: id });
      });
      await mostrarCodigo(codigo, 'Chave trocada: o código de recuperação novo');
    }),
    novoCodigo: () => tentar(async () => {
      if (!aberta || !config) return;
      const codigo = c.novoCodigoDeRecuperacao();
      await repo.salvarConfig({ ...config, recuperacao: await c.trancarComCodigo(aberta.chave, codigo) });
      await mostrarCodigo(codigo, 'O código de recuperação novo');
    }),
    /** as contas gov.br de pessoas (importadas da planilha) */
    contasGov: [...repo.itens()].filter(([, d]) => d.tipo === 'gov').map(([k, d]) => ({ id: k, nome: d.empresa, nivel: d.nivel || '', atualizadoEm: d.atualizadoEm, atualizadoPor: d.atualizadoPor })),
    /** embaralha cada conta da planilha com a chave do cofre (no navegador) e grava; devolve quantas */
    async importarContasGov(contas: readonly c.ContaGovDaPlanilha[]): Promise<number> {
      if (!aberta || aberta.dono !== id || !config || !eu) return 0;
      if (modoDesenvolvedor()) { toast(AVISO_DEV); return 0; }
      const itens: { id: string; doc: c.DocDoCofre }[] = [];
      for (const k of contas) {
        const segredos: c.SegredosDaEmpresa = { gov: { login: k.cpf, senha: k.senha, ...(k.obs ? { obs: k.obs } : {}) } };
        itens.push({ id: await c.idDaContaGov(k.cpf), doc: {
          tipo: 'gov', empresa: k.nome, codigo: null, nivel: k.nivel, versao: config.versao, ...(await c.cifrar(aberta.chave, segredos)),
          temGov: true, temCertificado: false, atualizadoEm: agora(), atualizadoPor: eu.nome,
        } });
      }
      await repo.salvarVarios(itens);
      return itens.length;
    },
    /** os segredos de um documento do cofre pelo id (as contas gov.br) */
    async lerPorId(docId: string): Promise<c.SegredosDaEmpresa | null> {
      const d = repo.itens().get(docId);
      if (!d || !aberta || aberta.dono !== id) return null;
      return c.decifrar<c.SegredosDaEmpresa>(aberta.chave, d);
    },
    /** muda uma conta gov.br a partir de como está no banco agora (como o mudar das empresas): `parte` recebe a conta relida e
     *  devolve a nova. Devolve o que foi gravado (null = não gravou). O nome, o tipo e o nível ficam. */
    async salvarConta(docId: string, parte: (atual: c.SenhaGov) => c.SenhaGov): Promise<c.SenhaGov | null> {
      if (!aberta || aberta.dono !== id || !config || !eu) return null;
      if (modoDesenvolvedor()) { toast(AVISO_DEV); return null; }
      const gravado: { gov: c.SenhaGov | null } = { gov: null };
      const chave = aberta.chave, versao = config.versao, por = eu.nome;
      await repo.mudarItem(docId, async d => {
        if (!d) throw new Error('essa conta não está mais no cofre.');
        const r = await c.docComSegredosMudados(chave, d, s => ({ ...s, gov: parte(s.gov || { login: '', senha: '' }) }),
          { empresa: d.empresa, codigo: d.codigo, versao, atualizadoEm: agora(), atualizadoPor: por });
        gravado.gov = r.segredos.gov || null;
        return { ...d, ...r.doc };
      });
      toast('Salvo no cofre.');
      return gravado.gov;
    },
    /** os segredos de uma empresa (null = ainda não tem nada no cofre) */
    async ler(empresa: string): Promise<c.SegredosDaEmpresa | null> {
      const d = repo.itens().get(formatos.slug(empresa));
      if (!d || !aberta || aberta.dono !== id) return null;
      return c.decifrar<c.SegredosDaEmpresa>(aberta.chave, d);
    },
    /**
     * Muda os segredos de uma empresa a partir de como estão no banco agora (30/10/2026, revisão dos dados): parte recebe
     * os segredos atuais (relidos e desembaralhados na hora de gravar) e devolve os novos; só a parte que a pessoa editou
     * muda. Devolve o que foi gravado (null = não gravou). O documento que não abre com a chave do cofre para aqui, sem
     * gravar por cima.
     */
    async mudar(empresa: string, codigo: number | null, parte: (atuais: c.SegredosDaEmpresa) => c.SegredosDaEmpresa, avisar = true): Promise<c.SegredosDaEmpresa | null> {
      if (!aberta || aberta.dono !== id || !config || !eu) return null;
      if (modoDesenvolvedor()) { toast(AVISO_DEV); return null; }
      const gravado: { segredos: c.SegredosDaEmpresa | null } = { segredos: null };
      const chave = aberta.chave, versao = config.versao, por = eu.nome;
      await repo.mudarItem(formatos.slug(empresa), async d => {
        const r = await c.docComSegredosMudados(chave, d, parte, { empresa, codigo, versao, atualizadoEm: agora(), atualizadoPor: por });
        gravado.segredos = r.segredos;
        return r.doc;
      });
      if (avisar) toast('Salvo no cofre.');
      return gravado.segredos;
    },
    async salvar(empresa: string, codigo: number | null, segredos: c.SegredosDaEmpresa, avisar = true) {
      if (!aberta || aberta.dono !== id || !config || !eu) return;
      if (modoDesenvolvedor()) { toast(AVISO_DEV); return; }
      const cifrado = await c.cifrar(aberta.chave, segredos);
      await repo.salvar(formatos.slug(empresa), { empresa, codigo, versao: config.versao, ...cifrado, ...c.metaDosSegredos(segredos), atualizadoEm: agora(), atualizadoPor: eu.nome });
      if (avisar) toast('Salvo no cofre.');
    },
  };
}

export type VmCofre = ReturnType<typeof useCofre>;
