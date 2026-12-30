// O Lançatudo no banco do Entregas, com o login da equipe (bancoDoContabil.firestore.ts), debaixo da empresa no Extrator:
//   extrator/{slug(nome)}/lancatudo/config     → { regras, lembradas } (vale em todo mês)
//   extrator/{slug(nome)}/lancatudo/{aaaa-mm}  → { competencia, decisoes, exportacoes }
//   extrator/{slug(nome)}/lancatudo/limpezas   → { lotes } (as regras apagadas pela limpeza, para o Desfazer; 18/12/2026)
// Carrega só a empresa e o mês abertos (dois documentos ouvidos); grava o documento inteiro, com quem e quando. A tela já
// mostra a mudança na hora (o estado local vai antes da resposta do banco). No modo desenvolvedor, a gravação é fingida.
import { escutasDoBanco, formatos, lancatudo } from '@nads/core';
import { deleteField, doc, getDoc, setDoc as setDocBruto, type DocumentReference, type DocumentSnapshot } from 'firebase/firestore';
import { guardar } from '../../../comum/modoDesenvolvedor';
import { bancoDoContabil, COLECAO_EXTRATOR, gravarInsistindo } from './bancoDoContabil.firestore';
import { ouvirInsistindo } from './ouvirInsistindo.firestore';
import { SEM_CONEXAO } from './lcdpr';
import type { ConfigNoBanco, MesNoBanco, RepoLancatudo, ResumoDoBanco, ResumosNoBanco } from './lancatudo';

const setDoc = guardar(setDocBruto) as typeof setDocBruto;

const erroDe = (e: Error) => 'Não deu para salvar no banco: ' + e.message;
// a escuta que deu erro (cota, permissão) está morta: religa ao ser lida de novo, mas no máximo uma vez por minuto, para
// não abrir uma escuta nova a cada desenho da tela (17/12/2026)
const RELIGAR_DEPOIS_DE_ERRO_MS = 60 * 1000;
/** de quanto em quanto tempo ouve de novo o documento que ficou sem resposta do servidor */
const RELIGAR_SEM_CONEXAO_MS = 15 * 1000;

/**
 * Ouve um documento que a tela depois grava inteiro (30/12/2026, como no LCDPR: sem rede, o mês nunca aberto neste computador
 * aparecia vazio, e a próxima gravação apagava o do banco). chegou: só com a resposta de verdade (o documento, ou o servidor
 * dizendo que ele não existe). semConexao: o "não existe" que veio só do guardado; ouve de novo sozinho, no lugar da antiga.
 */
function ouvirDocumento(ref: DocumentReference, chegou: (s: DocumentSnapshot) => void, semConexao: () => void, falhou: (e: unknown) => void): () => void {
  let parar = () => {};
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const ouvir = () => {
    parar = ouvirInsistindo(ref, s => {
      clearTimeout(relogio);
      if (s.exists() || !s.metadata.fromCache) { chegou(s); return; }
      relogio = setTimeout(() => { parar(); ouvir(); }, RELIGAR_SEM_CONEXAO_MS);
      semConexao();
    }, e => { clearTimeout(relogio); falhou(e); });
  };
  ouvir();
  return () => { clearTimeout(relogio); parar(); };
}

export function criarLancatudoFirestore(quem: () => string): RepoLancatudo {
  const db = bancoDoContabil();
  let ver = 0;
  const ouvintes = new Set<() => void>();
  const mudou = () => { ver++; for (const f of ouvintes) f(); };
  // as escutas que ninguém lê há 15 minutos se desligam, como no Extrator (17/12/2026: antes ficava uma escuta viva por
  // empresa, mês e competência que passou pela aba, até recarregar a página)
  const escutas = escutasDoBanco.criarEscutas(mudou);
  const paradas = new Map<string, () => void>();
  const falhas = new Map<string, number>(); // chave da escuta → quando deu erro
  /** Abre a escuta `chave` (ou marca a leitura dela); devolve true se precisa abrir agora. */
  const precisaAbrir = (chave: string, existe: boolean): boolean => {
    if (!existe) return true;
    const t = falhas.get(chave);
    if (t !== undefined && Date.now() - t >= RELIGAR_DEPOIS_DE_ERRO_MS) { paradas.get(chave)?.(); return true; }
    escutas.usar(chave);
    return false;
  };
  const abrir = (chave: string, parar: () => void, esquecer: () => void) => {
    falhas.delete(chave);
    paradas.set(chave, parar);
    escutas.guardar(chave, () => { parar(); paradas.delete(chave); falhas.delete(chave); esquecer(); });
  };
  // o último estado que o banco confirmou, para a gravação que falha voltar a ele (PD-3, 17/12/2026)
  const configsFirmes = new Map<string, ConfigNoBanco>();
  const mesesFirmes = new Map<string, MesNoBanco>();
  const configs = new Map<string, ConfigNoBanco>();
  const meses = new Map<string, MesNoBanco>();
  const ref = (empresa: string, id: string) => doc(db, COLECAO_EXTRATOR, formatos.slug(empresa), 'lancatudo', id);
  // o resumo do mês de todas as empresas (o painel, 17/12/2026): um documento por mês, no mesmo caminho dos outros
  const resumos = new Map<string, ResumosNoBanco>();
  const refDoResumo = (competencia: string) => doc(db, COLECAO_EXTRATOR, '_resumo', 'lancatudo', competencia);
  const doDocumento = (d: Record<string, unknown> | undefined): Map<number, Record<string, ResumoDoBanco>> => {
    const r = new Map<number, Record<string, ResumoDoBanco>>();
    for (const [cod, bancos] of Object.entries(d || {})) {
      const n = Number(cod);
      if (!Number.isFinite(n) || !bancos || typeof bancos !== 'object') continue;
      const doCod: Record<string, ResumoDoBanco> = {};
      for (const [banco, v] of Object.entries(bancos as Record<string, Partial<ResumoDoBanco>>)) {
        if (!v || typeof v !== 'object' || typeof v.linhas !== 'number') continue;
        // 18/12/2026: os campos do fechamento só quando existem (o ausente é "não se sabe" na lista, não 0 nem false)
        const n = (k: 'semLinha' | 'aExportar') => (typeof v[k] === 'number' ? { [k]: Number(v[k]) } : {});
        const b = (k: 'semExtrato' | 'ponta' | 'parcial' | 'semCodigo') => (typeof v[k] === 'boolean' ? { [k]: !!v[k] } : {});
        doCod[banco] = { linhas: v.linhas, pendentes: Number(v.pendentes) || 0, prontas: Number(v.prontas) || 0, em: String(v.em || ''),
          ...(v.exportadoEm ? { exportadoEm: String(v.exportadoEm), exportadoPor: String(v.exportadoPor || '') } : {}),
          ...(typeof v.nome === 'string' && v.nome ? { nome: v.nome } : {}),
          ...b('semExtrato'), ...b('ponta'), ...b('parcial'), ...b('semCodigo'), ...n('semLinha'), ...n('aExportar') };
      }
      r.set(n, doCod);
    }
    return r;
  };
  return {
    exemplos: false,
    config(empresa) {
      const chave = 'config|' + empresa;
      const ja = configs.get(empresa);
      if (!precisaAbrir(chave, !!ja)) return ja!;
      const c: ConfigNoBanco = ja || { carregada: false, config: lancatudo.configVazia(), erro: '' };
      configs.set(empresa, c);
      const parar = ouvirDocumento(ref(empresa, 'config'), s => {
        const nova = { carregada: true, config: lancatudo.configDoDocumento(s.data()), erro: '' };
        configs.set(empresa, nova);
        if (!s.metadata.hasPendingWrites) configsFirmes.set(empresa, nova);
        mudou();
      }, () => {
        // o que já tinha chegado fica, com o carregada: só o aviso
        const atual = configs.get(empresa) ?? c;
        if (atual.erro === SEM_CONEXAO) return;
        configs.set(empresa, { ...atual, erro: SEM_CONEXAO });
        mudou();
      }, e => {
        // o erro NÃO marca como carregada (17/12/2026, PD-2): com a config vazia por carregada, a próxima gravação
        // apagava no banco as regras e as contas aprendidas. Se já tinha chegado, os dados e o carregada ficam.
        falhas.set(chave, Date.now());
        configs.set(empresa, { ...(configs.get(empresa) ?? c), erro: (e as Error)?.message || String(e) });
        mudou();
      });
      abrir(chave, parar, () => { configs.delete(empresa); configsFirmes.delete(empresa); });
      return c;
    },
    async salvarConfig(empresa, c) {
      const antes = configs.get(empresa);
      if (!antes?.carregada) throw new Error('as regras da empresa ainda não chegaram do banco');
      const posto = { ...antes, config: c };
      configs.set(empresa, posto);
      mudou();
      try {
        await gravarInsistindo(() => setDoc(ref(empresa, 'config'), { ...lancatudo.documentoDaConfig(c), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) }), 'config|' + empresa);
        if (configs.get(empresa) === posto) configsFirmes.set(empresa, posto);
      } catch (e) {
        // só desfaz se a memória ainda é desta gravação, e volta ao que o banco confirmou (17/12/2026, PD-3: o "antes"
        // desta chamada desfazia a gravação seguinte, que tinha ido ao banco)
        if (configs.get(empresa) === posto) { configs.set(empresa, configsFirmes.get(empresa) ?? antes); mudou(); }
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    // 18/12/2026: sem escuta (1 leitura só ao limpar ou desfazer); o documento é gravado antes do config, em separado e não
    // num lote: o lote é fingido no modo desenvolvedor e o setDoc deste caminho não, e as duas gravações ficariam desencontradas
    async limpezas(empresa) {
      try { return lancatudo.limpezasDoDocumento((await getDoc(ref(empresa, 'limpezas'))).data()); } catch (e) { throw new Error('Não deu para ler o banco: ' + (e as Error).message, { cause: e }); }
    },
    async salvarLimpezas(empresa, lotes) {
      try {
        await gravarInsistindo(() => setDoc(ref(empresa, 'limpezas'), { ...lancatudo.documentoDasLimpezas(lotes), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) }), 'limpezas|' + empresa);
      } catch (e) { throw new Error(erroDe(e as Error), { cause: e }); }
    },
    mes(empresa, competencia) {
      const k = empresa + '|' + competencia;
      const chave = 'mes|' + k;
      const ja = meses.get(k);
      if (!precisaAbrir(chave, !!ja)) return ja!;
      const m: MesNoBanco = ja || { carregado: false, mes: lancatudo.mesVazio(competencia), erro: '' };
      meses.set(k, m);
      const parar = ouvirDocumento(ref(empresa, competencia), s => {
        const novo = { carregado: true, mes: lancatudo.mesDoDocumento(s.data(), competencia), erro: '' };
        meses.set(k, novo);
        if (!s.metadata.hasPendingWrites) mesesFirmes.set(k, novo);
        mudou();
      }, () => {
        // o que já tinha chegado fica, com o carregado: só o aviso
        const atual = meses.get(k) ?? m;
        if (atual.erro === SEM_CONEXAO) return;
        meses.set(k, { ...atual, erro: SEM_CONEXAO });
        mudou();
      }, e => {
        // o erro NÃO marca como carregado (17/12/2026, PD-2): o mês vazio por carregado apagava decisões e exportações
        falhas.set(chave, Date.now());
        meses.set(k, { ...(meses.get(k) ?? m), erro: (e as Error)?.message || String(e) });
        mudou();
      });
      abrir(chave, parar, () => { meses.delete(k); mesesFirmes.delete(k); });
      return m;
    },
    // 18/12/2026: só o que já chegou, sem abrir escuta (as dicas do comprovante de outro mês não leem nada)
    mesSeAberto(empresa, competencia) {
      const m = meses.get(empresa + '|' + competencia);
      return m?.carregado ? m : null;
    },
    async salvarMes(empresa, m) {
      const k = empresa + '|' + m.competencia;
      const antes = meses.get(k);
      if (!antes?.carregado) throw new Error('o mês ainda não chegou do banco');
      const posto = { ...antes, mes: m };
      meses.set(k, posto);
      mudou();
      try {
        await gravarInsistindo(() => setDoc(ref(empresa, m.competencia), { ...lancatudo.documentoDoMes(m), atualizadoEm: new Date().toISOString(), atualizadoPor: quem().slice(0, 100) }), 'mes|' + k);
        if (meses.get(k) === posto) mesesFirmes.set(k, posto);
      } catch (e) {
        // só desfaz se a memória ainda é desta gravação, e volta ao que o banco confirmou (17/12/2026, PD-3)
        if (meses.get(k) === posto) { meses.set(k, mesesFirmes.get(k) ?? antes); mudou(); }
        throw new Error(erroDe(e as Error), { cause: e });
      }
    },
    resumos(competencia) {
      const chave = 'resumo|' + competencia;
      const ja = resumos.get(competencia);
      if (!precisaAbrir(chave, !!ja)) return ja!;
      const r: ResumosNoBanco = ja || { carregado: false, porEmpresa: new Map() };
      resumos.set(competencia, r);
      const parar = ouvirInsistindo(refDoResumo(competencia), s => { resumos.set(competencia, { carregado: true, porEmpresa: doDocumento(s.data()) }); mudou(); },
        () => {
          falhas.set(chave, Date.now());
          // o painel só lê: no erro mostra o que já tinha (ou vazio), sem risco de gravação
          resumos.set(competencia, { carregado: true, porEmpresa: resumos.get(competencia)?.porEmpresa ?? new Map() });
          mudou();
        });
      abrir(chave, parar, () => { resumos.delete(competencia); });
      return r;
    },
    async salvarResumos(competencia, codigo, porBanco, valem) {
      // os bancos da empresa que não valem mais no mês saem do resumo (17/12/2026, PD-4: o do banco genérico ou o de uma
      // conta trocada ficava para sempre e o painel somava em dobro). Sem a lista, só junta. Todos os bancos numa gravação (18/12/2026)
      const guardados = Object.keys(resumos.get(competencia)?.porEmpresa.get(codigo) ?? {});
      const velhos = valem ? guardados.filter(id => !(id in porBanco) && !valem.includes(id)) : [];
      await gravarInsistindo(() => setDoc(refDoResumo(competencia), { [String(codigo)]: {
        ...JSON.parse(JSON.stringify(porBanco)),
        ...Object.fromEntries(velhos.map(id => [id, deleteField()])),
      } }, { merge: true }), 'resumo|' + competencia + '|' + codigo + '|' + Object.keys(porBanco).sort().join());
    },
    assinar(f) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    versao: () => ver,
  };
}
