// A aba "Em bloco" da Gestão de documentos (30/12/2026: "faz tbm uma aba que facilita, que ajuda na configuracao em bloco"): marca as
// empresas, diz o que pedir e o que não pedir, e aplica em todas de uma vez. O que não foi marcado segue como está em cada uma.
// Dá para desfazer enquanto a tela está aberta.
import { areaCliente as ac, empresas as em, formatos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useMemo, useState } from 'react';

const cad = em.cadastro;
export interface EmpresaDoBloco {
  codigo: number; nome: string; ligado: boolean; desmarcados: readonly string[]; extras: readonly string[];
  opcoes: readonly (ac.ItemDaRelacao & { marcado: boolean })[];
}
export type Escolha = '' | 'sim' | 'nao';
type Gravar = (nome: string, codigo: number | null, f: (c: em.cadastro.CadastroDaEmpresa) => em.cadastro.CadastroDaEmpresa) => Promise<void>;

const lerEscolha = (v: boolean | undefined): Escolha => (v === undefined ? '' : v ? 'sim' : 'nao');
const empresasEscritas = (n: number) => n + (n === 1 ? ' empresa' : ' empresas');

export function useEmBloco<L extends EmpresaDoBloco>({ linhas, achadas, gravar, por }: { linhas: readonly L[]; achadas: readonly L[]; gravar: Gravar; por: string }) {
  const { modal, toast } = useRetorno();
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [escolhas, setEscolhas] = useState<Readonly<Record<string, boolean>>>({});
  const [ligada, setLigada] = useState<boolean | undefined>(undefined);
  const [criados, setCriados] = useState<readonly string[]>([]);
  const [aplicando, setAplicando] = useState(false);
  const [desfazer, setDesfazer] = useState<readonly { nome: string; codigo: number; antes: em.cadastro.RelacaoGravada; depois: em.cadastro.RelacaoGravada }[]>([]);

  const documentos = useMemo(() => ac.documentosEmBloco([...linhas.flatMap(l => l.extras), ...criados]), [linhas, criados]);
  const alvos = linhas.filter(l => marcadas.has(l.nome));
  const depoisDe = (l: EmpresaDoBloco): em.cadastro.RelacaoEmBloco => ({ ...ac.aplicarEscolhas(l.opcoes, l, escolhas), ...(ligada === undefined ? {} : { ligada }) });
  const muda = (l: EmpresaDoBloco) => {
    const d = depoisDe(l);
    return (d.ligada !== undefined && d.ligada !== l.ligado) || d.desmarcados!.join('\n') !== l.desmarcados.join('\n') || d.extras!.join('\n') !== l.extras.join('\n');
  };
  const mudam = alvos.filter(muda);
  const nomes = (v: boolean) => documentos.filter(d => escolhas[d.id] === v).map(d => d.rotulo);
  const resumo = [
    ligada === undefined ? '' : ligada ? 'Liga o passo a passo' : 'Desliga o passo a passo',
    nomes(true).length ? 'Pede: ' + nomes(true).join(', ') : '',
    nomes(false).length ? 'Não pede: ' + nomes(false).join(', ') : '',
  ].filter(Boolean);
  // no pé da tela, a lista comprida vira a conta; a janela de confirmar mostra tudo
  const curto = (n: string[], verbo: string) => (!n.length ? '' : verbo + ' ' + (n.length > 3 ? n.length + ' documentos' : n.join(', ')));
  const resumoCurto = [ligada === undefined ? '' : resumo[0], curto(nomes(true), 'Pede'), curto(nomes(false), 'Não pede')].filter(Boolean);
  /** o que falta para poder aplicar; '' = pode (30/12/2026: "porque eu nao consigo clicar?", com o botão apagado e sem dizer o motivo) */
  const falta = !alvos.length ? 'Primeiro marque as empresas do lado esquerdo.' : !resumo.length ? 'Agora escolha do lado direito o que pedir ou não pedir.'
    : !mudam.length ? (alvos.length === 1 ? 'Essa empresa já está assim' : 'Essas empresas já estão assim') + ', não há o que mudar.' : '';
  /** como as marcadas estão hoje, documento a documento */
  const pedem = useMemo(() => {
    const conta: Record<string, number> = {};
    for (const l of linhas) if (marcadas.has(l.nome)) for (const [id, pede] of Object.entries(ac.escolhasDaEmpresa(l.opcoes, documentos))) if (pede) conta[id] = (conta[id] || 0) + 1;
    return conta;
  }, [linhas, marcadas, documentos]);
  const comoEsta = (quantas: number, sim: string, nao: string) => (!alvos.length ? '' : quantas === alvos.length ? 'já ' + sim : !quantas ? nao : quantas + ' de ' + alvos.length + ' ' + sim);
  const todasMarcadas = achadas.length > 0 && achadas.every(l => marcadas.has(l.nome));

  return {
    marcadas, documentos, falta, resumoCurto, aplicando, todasMarcadas,
    hoje: (id: string) => comoEsta(pedem[id] || 0, alvos.length === 1 ? 'pede' : 'pedem', alvos.length === 1 ? 'não pede' : 'nenhuma pede'),
    passoHoje: comoEsta(alvos.filter(l => l.ligado).length, alvos.length === 1 ? 'ligado' : 'ligadas', alvos.length === 1 ? 'desligado' : 'todas desligadas'),
    temEscolha: resumo.length > 0,
    quantasMarcadas: alvos.length, quantasMudam: mudam.length, quantasDesfaz: desfazer.length,
    /** marcadas que o filtro de agora esconde: vão mudar também */
    foraDoFiltro: alvos.filter(l => !achadas.includes(l)).length,
    marcar: (nome: string) => setMarcadas(m => { const n = new Set(m); if (!n.delete(nome)) n.add(nome); return n; }),
    marcarTodas: () => setMarcadas(m => { const n = new Set(m); for (const l of achadas) { if (todasMarcadas) n.delete(l.nome); else n.add(l.nome); } return n; }),
    escolha: (id: string): Escolha => lerEscolha(escolhas[id]),
    escolher: (id: string, v: Escolha) => setEscolhas(e => (v ? { ...e, [id]: v === 'sim' } : Object.fromEntries(Object.entries(e).filter(([k]) => k !== id)))),
    passoAPasso: lerEscolha(ligada),
    mudarPassoAPasso: (v: Escolha) => setLigada(v ? v === 'sim' : undefined),
    criar(nome: string): boolean {
      const novo = ac.documentoProprio(nome);
      if (!novo) { toast('Escreva o nome do documento.'); return false; }
      const id = documentos.find(d => formatos.slug(d.rotulo) === formatos.slug(novo.rotulo))?.id ?? novo.id;
      if (id === novo.id) setCriados(c => [...c, id]);
      setEscolhas(e => ({ ...e, [id]: true }));
      return true;
    },
    comecarIgual(l: EmpresaDoBloco) { setEscolhas(ac.escolhasDaEmpresa(l.opcoes, ac.documentosEmBloco([...linhas.flatMap(x => x.extras), ...criados]))); setLigada(undefined); setMarcadas(new Set()); },
    limpar() { setEscolhas({}); setLigada(undefined); setMarcadas(new Set()); setCriados([]); },
    async aplicar() {
      if (aplicando) return;
      if (falta) { toast(falta); return; }
      const ok = await modal<boolean>({ icone: 'checkCircle', titulo: 'Mudar ' + empresasEscritas(mudam.length) + '?', texto: resumo.join('. ') + '.', botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: 'Aplicar', valor: true, variante: 'btn-primary' }] });
      if (!ok) return;
      setAplicando(true);
      try {
        // as escolhas valem sobre o cadastro como ele está na hora de gravar, não sobre o que a tela mostrava
        // e o Desfazer guarda o antes e o depois desse mesmo cadastro
        const voltar = await Promise.all(mudam.map(async l => {
          let antes: em.cadastro.RelacaoGravada = {}, depois: em.cadastro.RelacaoGravada = {};
          await gravar(l.nome, l.codigo, c => {
            antes = c;
            const novo = cad.mudarRelacaoEmBloco(c, depoisDe({ ...l, desmarcados: c.relacaoDesmarcados || [], extras: c.relacaoExtras || [] }), por, new Date(), 'Em bloco. ' + resumo.join('. '));
            depois = novo;
            return novo;
          });
          return { nome: l.nome, codigo: l.codigo, antes, depois };
        }));
        setDesfazer(voltar);
        setEscolhas({}); setLigada(undefined); setMarcadas(new Set());
        toast('Pronto: ' + empresasEscritas(voltar.length) + '.');
      } finally { setAplicando(false); }
    },
    async voltarAtras() {
      if (aplicando) return;
      setAplicando(true);
      try {
        // só o que o bloco mudou: o que foi marcado na empresa depois do Aplicar fica
        await Promise.all(desfazer.map(d => gravar(d.nome, d.codigo, c => cad.mudarRelacaoEmBloco(c, cad.inversoDoBloco(c, d.antes, d.depois), por, new Date(), 'Desfez a mudança em bloco'))));
        toast('Desfeito: ' + empresasEscritas(desfazer.length) + '.');
        setDesfazer([]);
      } finally { setAplicando(false); }
    },
  };
}
