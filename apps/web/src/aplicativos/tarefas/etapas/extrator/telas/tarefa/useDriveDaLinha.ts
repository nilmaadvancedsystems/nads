// ViewModel do Drive na linha do banco (etapa dos extratos): "Buscar no Drive" procura o extrato da
// competência na pasta da empresa (pasta do ano, pelo mapa do robô do Entregas), baixa a cópia, lê e
// importa — o PDF não é guardado, só os lançamentos e de qual arquivo do Drive vieram. Sem login do
// Entregas, pede primeiro (o mesmo usuário das Pendências). Não achou um só: a pessoa escolhe entre os
// candidatos. "Visualizar" pede ao robô um link temporário (~30 min) e só abre; o link não é guardado.
import { creditor, extrator as x } from '@nads/core';
import { useOcupado } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { useDrive } from '../../dados/repo';
import { useGuardado } from '../../../../../../comum/guardado';
import type { useImportacao } from '../importacao/useImportacao';
import { tempo, type AndamentoDeExtratos } from './AndamentoDosExtratos';

type Vm = ReturnType<typeof useImportacao>;
type Linha = Vm['bancos'][number];

const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** o fim do aviso da releitura: quantos extratos relidos não fecham com o saldo que o banco imprime */
const avisoDoSaldo = (n: number) => (!n ? '' : n === 1 ? ' · 1 não fecha com o saldo do banco: confira' : ' · ' + n + ' não fecham com o saldo do banco: confira');

export function useDriveDaLinha(vm: Vm, codigo: number | null) {
  const { drive, acesso } = useDrive();
  const [login, setLogin] = useState({ aberto: false, usuario: '', senha: '', entrando: false, erro: '' });
  const [pendente, setPendente] = useState<Linha | null>(null);
  // mes: o mês da grade em que entra (o Selecionar no Drive de um mês, 17/11/2026); sem ele, a competência da tela
  const [escolha, setEscolha] = useState<{ linha: Linha; texto: string; candidatos: creditor.ArquivoAchado[]; mes?: string; titulo?: string } | null>(null);
  const [buscando, setBuscando] = useState<string | null>(null);
  // o navegador de pastas do Selecionar no Drive (17/11/2026: "quero sistemas de pastas e diretórios, tudo bonitinho")
  const [navegador, setNavegador] = useState<{ linha: Linha; mes: string; itens: readonly creditor.ItemDrive[]; raiz: string; pasta: string } | null>(null);
  // "Cancelar" a busca de vários meses: para antes do próximo mês
  const cancelado = useRef(false);
  const [cancelando, setCancelando] = useState(false);
  // a janela do andamento do "Todos pelo Drive" (08/10/2026: "janela de andamento"): mês por mês do banco
  // o mês que o "Todos pelo Drive" está buscando agora: a célula dele na grade gira (Vitor, 09/10/2026: no lugar da janela)
  const [mesAtual, setMesAtual] = useState<string | null>(null);
  const [lote, setLote] = useState<{ banco: string; meses: string[]; feitos: { mes: string; ok: boolean }[]; atual: string; inicio: number; pronto: boolean } | null>(null);
  const [agora] = useState(() => Date.now());
  // os extratos que foram para o Drive e ainda não viraram arquivo de lá ('banco|mes' → o envio), guardados (Vitor,
  // 19/10/2026: "deixe um ícone do Drive do lado esquerdo desse check, carregando; quando upar, ele fica igual aos outros")
  const [subindo, setSubindo] = useGuardado<Record<string, { envio: string; em: number }>>('drive-subindo|' + (codigo ?? ''), {});
  // o extrato sendo lido e mandado ao Drive agora (os bytes ainda saindo deste navegador)
  const [enviando, setEnviando] = useState(0);
  // sem o relógio de 1 s (19/10/2026: redesenhava a página dos bancos inteira a cada segundo do lote, para uma janela de
  // andamento que não aparece mais na tela)
  // o que fazer depois de entrar, quando o login foi pedido por outra coisa (o Pedir extratos)
  const depois = useRef<(() => void) | null>(null);

  // o arquivo do Drive já lido nesta tela (10 minutos): quem diz o mês é o que está dentro dele, e o OCR não roda duas vezes
  const lidosDoDrive = useRef(new Map<string, { em: number; lido: x.ArquivoLido }>());
  async function lerDoDrive(a: { id: string; nome: string }): Promise<x.ArquivoLido> {
    const guardado = lidosDoDrive.current.get(a.id);
    if (guardado && Date.now() - guardado.em < 10 * 60e3) return guardado.lido;
    const conteudo = await drive.baixar(a.id, a.nome);
    const lido = await x.lerArquivo(a.nome, new Uint8Array(conteudo), 'banco');
    lidosDoDrive.current.set(a.id, { em: Date.now(), lido });
    return lido;
  }
  const vmAgora = useRef(vm);
  vmAgora.current = vm;
  const contaDa = (linha: Linha) => ({ nome: linha.nome, marca: linha.marca, conta: linha.numeroConta });
  /**
   * O arquivo que tem o mês dentro (Vitor, 07/12/2026, na 175: "mês 05 tá puxando o extrato do mês de abril"): os do nome do mês e, se
   * forem de outro, os dos meses vizinhos (o de abril e o de maio guardados um no lugar do outro). null = nenhum.
   */
  async function conferidoNoMes(linha: Linha, mes: string, arquivos: readonly { id: string; nome: string }[], serve: (lido: x.ArquivoLido) => boolean = l => !x.leituraDeOutroMes(l, mes)) {
    const outros: string[] = [];
    for (const a of arquivos) {
      const lido = await lerDoDrive(a);
      if (serve(lido)) return { arquivo: { id: a.id, nome: a.nome }, lido };
      outros.push(...x.mesesDaLeitura(lido));
    }
    const pasta = await drive.pastaDoCliente(codigo, [mes]);
    for (const a of x.extratosVizinhosNoDrive(pasta?.itens || [], pasta?.raiz || null, mes, contaDa(linha), outros.slice(0, 2))) {
      if (arquivos.some(b => b.id === a.id)) continue;
      const lido = await lerDoDrive(a);
      if (!lido.erro && x.mesesDaLeitura(lido).includes(mes) && serve(lido) && !x.deOutroBanco(lido.bancoNoTexto, linha.marca)) return { arquivo: { id: a.id, nome: a.nome }, lido };
    }
    return null;
  }

  // o saldo anterior dos extratos que abrem a conta e vieram do Drive antes de a leitura guardar o saldo: com o login,
  // pede o arquivo de novo ao robô e lê só o saldo (uma vez por arquivo; se não der, fica como está)
  const tentados = useRef(new Set<string>());
  const semSaldo = vm.extratosSemSaldo.map(a => a.id).join(',');
  const { gravarSaldoAnterior } = vm;
  useEffect(() => {
    if (!acesso.entrou) return;
    for (const a of vm.extratosSemSaldo) {
      if (!a.drive || tentados.current.has(a.id)) continue;
      tentados.current.add(a.id);
      const doDrive = a.drive;
      drive.baixar(doDrive.id, doDrive.nome)
        .then(conteudo => x.lerArquivo(doDrive.nome, new Uint8Array(conteudo), 'banco'))
        .then(lido => { if (typeof lido.saldoAnterior === 'number' && !x.releituraPerderiaMes(a, lido)) gravarSaldoAnterior(a.id, lido.saldoAnterior); })
        .catch(() => { /* sem o robô agora: fica sem o saldo (reimportar resolve) */ });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acesso.entrou, semSaldo]);

  // os extratos que vieram do Drive e foram lidos por um leitor mais velho: com o login, baixa cada um de novo e relê com o
  // leitor de agora, um de cada vez (Vitor, 14/10/2026: "corrija essas pendências em todas as empresas de todos os meses";
  // o importado do computador não tem como: o arquivo não fica guardado)
  const relidos = useRef(new Set<string>());
  // um laço de cada vez: cada releitura muda a lista, e o laço que já está rodando segue até o fim
  const relendo = useRef(false);
  const paraReler = vm.extratosParaReler.map(a => a.id).join(',');
  const { relerExtrato, religarAoDrive, avisar } = vm;
  useEffect(() => {
    if (!acesso.entrou || drive.exemplos || relendo.current) return;
    const fila = vm.extratosParaReler.filter(a => a.drive && !relidos.current.has(a.id));
    if (!fila.length) return;
    relendo.current = true;
    void (async () => {
      let n = 0, naoFecham = 0;
      for (const a of fila) {
        if (!a.drive) continue;
        relidos.current.add(a.id);
        try {
          let lido = await lerDoDrive(a.drive);
          // ligado ao arquivo de outro mês (07/12/2026, na 175: o maio apontava para o PDF de abril): acha o certo e liga nele
          const linha = vm.bancos.find(b => b.id === (a.banco || vm.bancos[0]?.id));
          const meses = [...new Set(a.lancamentos.map(l => l.data.slice(0, 7)))];
          if (linha && meses.length === 1 && x.leituraDeOutroMes(lido, meses[0])) {
            const pasta = await drive.pastaDoCliente(codigo, meses);
            const doNome = x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, meses[0], contaDa(linha)).arquivo;
            const certo = await conferidoNoMes(linha, meses[0], [a.drive, ...(doNome && doNome.id !== a.drive.id ? [doNome] : [])], l => x.leituraCobreOArquivo(a, l));
            if (certo) { religarAoDrive(a.id, certo.arquivo); lido = certo.lido; }
          }
          // a leitura nova que perderia um mês não troca nada: fica a de antes (como na releitura pelo Drive, logo abaixo)
          if (x.releituraPerderiaMes(a, lido) || x.releituraPioraOSaldo(a, lido)) continue;
          relerExtrato(a.id, lido);
          n++;
          if (lido.conferenciaPeloSaldo?.naoFecham) naoFecham++;
        } catch { /* sem o robô agora: fica como estava (na próxima vez que abrir, tenta de novo) */ }
      }
      relendo.current = false;
      if (n) avisar((n === 1 ? '1 extrato do Drive relido com o leitor novo' : n + ' extratos do Drive relidos com o leitor novo') + avisoDoSaldo(naoFecham));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acesso.entrou, paraReler]);

  // os importados do computador (ou do e-mail) lidos por um leitor mais velho: o arquivo não fica guardado, então busca o PDF
  // de cada mês dele no Drive e relê com o primeiro que cobre todos os meses (Vitor, 26/10/2026: na 183, o Stone e o Sicoob
  // de junho continuavam com a leitura antiga depois do leitor novo). Sem o PDF no Drive, fica como está (importar de novo).
  const relidosPeloDrive = useRef(new Set<string>());
  const relendoPeloDrive = useRef(false);
  const paraRelerPeloDrive = vm.extratosParaRelerPeloDrive.map(a => a.id).join(',');
  useEffect(() => {
    if (!acesso.entrou || drive.exemplos || relendoPeloDrive.current) return;
    const fila = vm.extratosParaRelerPeloDrive.filter(a => !relidosPeloDrive.current.has(a.id));
    if (!fila.length) return;
    relendoPeloDrive.current = true;
    void (async () => {
      let n = 0, naoFecham = 0;
      for (const a of fila) {
        relidosPeloDrive.current.add(a.id);
        const linha = vm.bancos.find(b => b.id === (a.banco || vm.bancos[0]?.id));
        if (!linha) continue;
        const meses = [...new Set(a.lancamentos.map(l => l.data.slice(0, 7)))].sort();
        const vistos = new Set<string>();
        for (const mes of meses) {
          try {
            const arq = await arquivoNoDrive(linha, mes);
            if (!arq || vistos.has(arq.id)) continue;
            vistos.add(arq.id);
            const lido = await lerDoDrive(arq);
            if (!x.leituraCobreOArquivo(a, lido) || x.releituraPioraOSaldo(a, lido)) continue;
            relerExtrato(a.id, lido);
            n++;
            if (lido.conferenciaPeloSaldo?.naoFecham) naoFecham++;
            break;
          } catch { /* sem o robô agora: na próxima vez que abrir, tenta de novo */ }
        }
      }
      relendoPeloDrive.current = false;
      if (n) avisar((n === 1 ? '1 extrato relido com o leitor novo (pelo PDF do Drive)' : n + ' extratos relidos com o leitor novo (pelo PDF do Drive)') + avisoDoSaldo(naoFecham));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acesso.entrou, paraRelerPeloDrive]);

  /**
   * Traz do Drive o primeiro dos arquivos do mês que tiver o extrato: o achado e, se ele vier vazio, os outros do mês (o
   * "(1)" com o mesmo nome pode ser outra coisa). 'vazio': nenhum tinha lançamento; false: não entrou (cancelou a pergunta).
   * Com o mês, o arquivo que é de outro não entra: procura o certo nos vizinhos (07/12/2026); sem ele, 'outro-mes'. O escolhido
   * pela pessoa (`escolhido`) não é trocado por outro: só avisa.
   */
  async function trazer(linha: Linha, arquivos: creditor.ArquivoAchado[], mes?: string, escolhido = false): Promise<boolean | 'vazio' | 'outro-mes'> {
    let outroMes = false;
    for (const [i, a] of arquivos.entries()) {
      const lido = await lerDoDrive(a);
      if (mes && x.leituraDeOutroMes(lido, mes) && !x.deOutroBanco(lido.bancoNoTexto, linha.marca)) { outroMes = true; continue; }
      const ok = await vm.importarDoDrive(linha.id, { id: a.id, nome: a.nome }, lido, mes, outroMes || i < arquivos.length - 1, linha.marca);
      if (ok !== 'vazio') return ok;
    }
    if (!outroMes || !mes) return 'vazio';
    const certo = escolhido ? null : await conferidoNoMes(linha, mes, arquivos);
    return certo ? vm.importarDoDrive(linha.id, certo.arquivo, certo.lido, mes, false, linha.marca) : 'outro-mes';
  }
  /** "05-2026.pdf é de 04/2026", para o aviso do arquivo que está no mês errado */
  const deQueMes = (a: { id: string; nome: string }) => {
    const meses = x.mesesDaLeitura(lidosDoDrive.current.get(a.id)?.lido || { nome: a.nome, lancamentos: [], erro: null });
    return a.nome + ' é de ' + meses.map(m => m.slice(5) + '/' + m.slice(0, 4)).join(', ');
  };
  /**
   * Mais de um arquivo no mês: baixa e passa cada um pela pré-verificação; se só um for o extrato da conta, é ele (Vitor,
   * 10/11/2026: a fatura e a aplicação na pasta do banco empatavam com o extrato). Sobrando dois ou mais, a pessoa escolhe.
   */
  async function soOExtrato(r: creditor.BuscaNoDrive, mes: string, marca?: string): Promise<creditor.BuscaNoDrive> {
    if (r.situacao !== 'varios') return r;
    const extratos: creditor.ArquivoAchado[] = [], deOutroMes: creditor.ArquivoAchado[] = [];
    for (const c of r.candidatos.filter(a => a.daCompetencia).slice(0, 6)) {
      const lido = await lerDoDrive(c);
      // (e o de outro banco, pelo cabeçalho: 12/11/2026)
      if (!lido.faturaDeCartao && !lido.naoEExtrato && !x.deOutroBanco(lido.bancoNoTexto, marca)) (x.leituraDeOutroMes(lido, mes) ? deOutroMes : extratos).push(c);
    }
    // só os de outro mês: segue com eles, que o trazer procura o certo nos vizinhos
    if (!extratos.length && deOutroMes.length) return { ...r, situacao: 'achou', arquivo: deOutroMes[0] };
    // (dois extratos do mês, e só um lista as aplicações da conta: é ele; 28/12/2026, na 174: o mensal do BB e o das Consultas)
    const completos = x.osCompletos(extratos, a => lidosDoDrive.current.get(a.id)?.lido || {});
    return completos.length === 1 ? { ...r, situacao: 'achou', arquivo: completos[0] } : r;
  }

  /** o achado primeiro, depois os outros do mesmo mês */
  const doMes = (r: { arquivo: creditor.ArquivoAchado | null; candidatos: creditor.ArquivoAchado[] }) =>
    r.arquivo ? [r.arquivo, ...r.candidatos.filter(c => c.id !== r.arquivo?.id && c.daCompetencia)] : [];

  async function usar(linha: Linha, a: creditor.ArquivoAchado, outros: creditor.ArquivoAchado[] = [], mes?: string, escolhido = false) {
    setEscolha(null);
    vm.marcarLendo(linha.id);
    try {
      const ok = await trazer(linha, [a, ...outros], mes, escolhido);
      if (ok === 'outro-mes' || ok === 'vazio') vm.marcarLendo(null);
      if (ok === 'outro-mes') vm.avisarErro('Este extrato é de outro mês', deQueMes(a) + ', e não de ' + (mes || '').slice(5) + '/' + (mes || '').slice(0, 4) + '. Nada foi importado.');
    } catch (e) {
      vm.marcarLendo(null);
      vm.avisarErro('O extrato não veio do Drive', mensagemDeErro(e));
    }
  }

  /**
   * A pasta da empresa no mapa do Drive; se algum dos meses não aparece nela, pede ao robô para reler a pasta na hora e
   * olha de novo (Vitor, 14/10/2026: no dia 13 o mapa da 58 estava velho e o BNB de 01 a 05, que estava no Drive desde
   * abril, não veio; o robô só refez o mapa de madrugada).
   */
  async function pastaComOsMeses(linha: Linha, meses: readonly string[]) {
    const pasta = await drive.pastaDoCliente(codigo, meses);
    const conta = { nome: linha.nome, marca: linha.marca, conta: linha.numeroConta };
    const falta = meses.some(m => x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, m, conta).situacao !== 'achou');
    if (!falta || !pasta || !drive.atualizarMapaDoCliente) return pasta;
    try { await drive.atualizarMapaDoCliente(pasta.raiz); } catch { return pasta; }
    return (await drive.pastaDoCliente(codigo, meses)) || pasta;
  }

  async function buscar(linha: Linha) {
    // o acesso de agora, não o do desenho
    if (!drive.acesso().entrou) {
      // aberto dentro do Entregas: o login é o de lá (sem pedir senha aqui)
      if (drive.loginDeFora) { vm.avisarErro('Entre no Entregas', 'O Drive usa o mesmo login do Entregas.'); return; }
      setPendente(linha); setLogin(l => ({ ...l, aberto: true, erro: '' })); return;
    }
    setBuscando(linha.id);
    try {
      const pasta = await pastaComOsMeses(linha, [vm.competencia]);
      const r = await soOExtrato(x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, vm.competencia, contaDa(linha)), vm.competencia, linha.marca);
      if (r.situacao === 'achou' && r.arquivo) await usar(linha, r.arquivo, doMes(r).slice(1), vm.competencia);
      else setEscolha({ linha, texto: x.mensagemDaBuscaDoExtrato(r, vm.competencia.slice(5) + '/' + vm.competencia.slice(0, 4)), candidatos: r.candidatos });
    } catch (e) {
      vm.avisarErro('Não consegui olhar o Drive', mensagemDeErro(e));
    } finally {
      setBuscando(null);
    }
  }

  /**
   * Selecionar no Drive (Vitor, 17/11/2026: "abre uma popup no mês do contábil da empresa e o usuário seleciona o arquivo"): a
   * janela de escolha com os arquivos do mês na pasta da empresa; o escolhido entra no extrato daquele mês.
   */
  async function selecionar(linha: Linha, mes: string) {
    // o acesso de agora, não o do desenho
    if (!drive.acesso().entrou) {
      if (drive.loginDeFora) { vm.avisarErro('Entre no Entregas', 'O Drive usa o mesmo login do Entregas.'); return; }
      depois.current = () => { void selecionar(linha, mes); };
      setLogin(l => ({ ...l, aberto: true, erro: '' }));
      return;
    }
    setBuscando(linha.id);
    try {
      const pasta = await drive.pastaDoCliente(codigo, [mes]);
      if (!pasta) { vm.avisarErro('Selecionar no Drive', 'Não achei a pasta da empresa no Drive.'); return; }
      // abre na pasta do mês (EXTRATOS › 2026 › 09) e a pessoa anda pelas pastas
      setNavegador({ linha, mes, itens: pasta.itens, raiz: pasta.raiz, pasta: x.pastaInicialDoMes(pasta.itens, pasta.raiz, mes) || pasta.raiz });
    } catch (e) {
      vm.avisarErro('Não consegui olhar o Drive', mensagemDeErro(e));
    } finally {
      setBuscando(null);
    }
  }

  /** No período: procura no Drive o extrato de cada mês que falta daquele banco e importa os que achar. */
  async function buscarNoPeriodo(linha: Linha, meses: string[]) {
    if (!meses.length) return;
    // o acesso de agora, não o do desenho
    if (!drive.acesso().entrou) {
      if (drive.loginDeFora) { vm.avisarErro('Entre no Entregas', 'O Drive usa o mesmo login do Entregas.'); return; }
      depois.current = () => { void buscarNoPeriodo(linha, meses); };
      setLogin(l => ({ ...l, aberto: true, erro: '' }));
      return;
    }
    setBuscando(linha.id);
    cancelado.current = false;
    setCancelando(false);
    const achados: string[] = [];
    const faltam: string[] = [];
    const vazios: string[] = [];
    const trocados: string[] = [];
    const jaVieram = new Set<string>();
    const rotuloDe = (m: string) => m.slice(5) + '/' + m.slice(0, 4);
    setLote({ banco: linha.nome, meses: meses.map(rotuloDe), feitos: [], atual: rotuloDe(meses[0]), inicio: Date.now(), pronto: false });
    const passou = (mes: string, ok: boolean, proximo?: string) => setLote(l => (l ? { ...l, feitos: [...l.feitos, { mes, ok }], atual: proximo || '' } : l));
    try {
      const pasta = await pastaComOsMeses(linha, meses);
      for (const [i, mes] of meses.entries()) {
        const seguinte = meses[i + 1] ? rotuloDe(meses[i + 1]) : '';
        // "Cancelar": para antes do próximo mês (o que já veio fica)
        if (cancelado.current) {
          vm.avisarErro(linha.nome + ': cancelado', achados.length ? 'Ficaram os que já vieram: ' + achados.join(', ') + '.' : 'Nenhum mês foi trazido.');
          return;
        }
        setMesAtual(mes);
        // já veio no PDF de um período ("09-2026 A 10-2026.pdf", 08/12/2026, na 49): não pergunta como importar o mesmo mês de novo
        if (jaVieram.has(mes)) { achados.push(rotuloDe(mes)); passou(rotuloDe(mes), true, seguinte); continue; }
        const r = await soOExtrato(x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, mes, contaDa(linha)), mes, linha.marca);
        const rotulo = mes.slice(5) + '/' + mes.slice(0, 4);
        if (r.situacao !== 'achou' || !r.arquivo) { faltam.push(rotulo); passou(rotulo, false, seguinte); continue; }
        // só conta como trazido o que entrou (Vitor, 19/10/2026: "fala que traz, mas não traz nada")
        const ok = await trazer(linha, doMes(r), mes);
        if (ok === 'vazio') vazios.push(rotulo);
        else if (ok === 'outro-mes') trocados.push(rotulo + ' (' + deQueMes(r.arquivo) + ')');
        else if (ok) {
          achados.push(rotulo);
          const arq = r.arquivo, lido = lidosDoDrive.current.get(arq.id)?.lido;
          if (lido && x.mesesDaLeitura(lido).includes(mes)) for (const m of x.mesesDaLeitura(lido)) if (x.noPeriodoDoNome(arq.nome, m)) jaVieram.add(m);
        }
        else faltam.push(rotulo);
        passou(rotulo, ok === true, seguinte);
      }
      if (faltam.length || vazios.length || trocados.length) {
        vm.avisarErro(linha.nome + ': ' + (achados.length ? 'trouxe ' + achados.join(', ') : 'nada veio do Drive'),
          [faltam.length ? 'Não achei no Drive: ' + faltam.join(', ') + '.' : '', vazios.length ? 'O arquivo do Drive não tem lançamentos (não é o extrato?): ' + vazios.join(', ') + '.' : '', trocados.length ? 'O arquivo do mês no Drive é de outro mês: ' + trocados.join(', ') + '.' : ''].filter(Boolean).join(' '));
      } else vm.avisar(linha.nome + ': extratos de ' + achados.join(', ') + ' trazidos do Drive');
    } catch (e) {
      vm.avisarErro('Não consegui olhar o Drive', mensagemDeErro(e));
    } finally {
      setBuscando(null);
      setCancelando(false);
      setMesAtual(null);
      // sem a janela do andamento (Vitor, 09/10/2026: "não gostei dessa popup"): o resumo fica no aviso
      setLote(null);
    }
  }

  async function entrar() {
    setLogin(l => ({ ...l, entrando: true, erro: '' }));
    try {
      await drive.entrarComGoogle();
      setLogin({ aberto: false, usuario: '', senha: '', entrando: false, erro: '' });
      const linha = pendente;
      setPendente(null);
      if (linha) void buscar(linha);
      const f = depois.current;
      depois.current = null;
      f?.();
    } catch (e) {
      setLogin(l => ({ ...l, entrando: false, erro: mensagemDeErro(e) }));
    }
  }

  /**
   * O extrato importado do computador vai para o Drive quando o mês não está lá (Vitor, 09/10/2026: "upe no drive o que ele
   * upou do pc"; o PDF de vários meses vai quebrado, um por mês). Vai para o Claudio Secretario e o arquivamento põe em
   * EXTRATOS/AAAA/MM/BANCÁRIOS/<BANCO>. Só com o login do Entregas.
   * O mês que já tem o extrato no Drive (Vitor, 06/11/2026: "as vezes o que está no drive tá errado"): o importado à mão é o
   * certo, então ele sobe e o do Drive vai para a pasta SUBSTITUÍDOS (o robô move; nada é apagado). Só nos meses em que a
   * pessoa importou (meses; sem eles, todos os do arquivo) e quando o do Drive é um só; mais de um, ou só candidato, não vai.
   */
  async function subirAoDrive(linha: Linha, fs: File[], cliente: string, meses?: string[], soOsMeses = false) {
    if (!drive.enviarAoDrive || !fs.length) return;
    // sem o Drive conectado, pede o login e manda depois (Vitor, 19/10/2026: na 289, o 06 e o 07 do Sicoob entraram e nunca
    // foram para o Drive, sem aviso; o olhinho não tinha o PDF para abrir)
    // o acesso de agora, não o do desenho
    if (!drive.acesso().entrou) {
      if (drive.loginDeFora || drive.exemplos) return;
      depois.current = () => { void subirAoDrive(linha, fs, cliente, meses, soOsMeses); };
      setLogin(l => ({ ...l, aberto: true, erro: '' }));
      return;
    }
    const mandados: string[] = [];
    setEnviando(n => n + 1);
    try {
      const pasta = await drive.pastaDoCliente(codigo, [vm.competencia, ...(meses || [])]);
      const conta = { nome: linha.nome, marca: linha.marca, conta: linha.numeroConta };
      for (const f of fs) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const lido = await x.lerArquivo(f.name, bytes.slice(), 'banco');
        // o extrato sem movimento vai inteiro, no mês dele (Vitor, 13/10/2026); o que não diz o mês, no mês para onde foi mandado
        // (16/11/2026: "mesmo se for sem movimento, deve ser arquivado!")
        const ext = (/\.[a-z0-9]+$/i.exec(f.name)?.[0] || '.pdf').toLowerCase();
        const mesSemMov = lido.semMovimento?.length === 1 ? lido.semMovimento[0] : lido.semMovimento && meses?.length === 1 ? meses[0] : null;
        const pedacos = mesSemMov ? [{ mes: mesSemMov, nome: x.nomeDoExtratoDoMes(linha.nome, mesSemMov, ext), bytes }]
          : lido.erro ? [] : await x.extratoPorMes(f.name, bytes, lido, linha.nome);
        for (const p of pedacos) {
          // só os meses escolhidos (o Enviar vários meses, com o mês escolhido no extrato de vários meses)
          if (soOsMeses && meses && !meses.includes(p.mes)) continue;
          const r = x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, p.mes, conta);
          // já tem o extrato DESTE mês no Drive: não manda de novo. (Vitor, 19/10/2026: "não está sendo armazenado" — o mês
          // sem arquivo devolve como candidatos os extratos dos OUTROS meses, e o envio era pulado em toda empresa que já
          // tinha algum extrato no Drive)
          const doNome = r.situacao === 'achou' && r.arquivo && (!meses || meses.includes(p.mes)) && x.arquivoDoBanco(r.arquivo, conta) ? r.arquivo : null;
          // o arquivo com o nome do mês que é de outro mês não é substituído (é o extrato do outro): o importado sobe ao lado dele
          // (nem o PDF de um período, que tem os outros meses dentro; 08/12/2026)
          const trocado = !!doNome && (x.noPeriodoDoNome(doNome.nome, p.mes) === true || x.leituraDeOutroMes(await lerDoDrive(doNome), p.mes));
          const substituir = doNome && !trocado ? doNome.id : undefined;
          // só o arquivo do mês que é DESTE banco conta como "o mês já está lá" (Vitor, 15/12/2026, na 429: dos 4 Santander de 01 a 04,
          // só um ia para o Drive; o "MM-2026.pdf" sem banco, de outro banco, fazia o envio pular os outros, sem aviso)
          const jaEstaLa = r.situacao === 'achou' || r.situacao === 'varios' || r.candidatos.some(c => c.daCompetencia)
            ? [...(r.arquivo ? [r.arquivo] : []), ...r.candidatos.filter(c => c.daCompetencia)].some(c => x.arquivoDoBanco(c, conta))
            : false;
          if (!substituir && !trocado && jaEstaLa) {
            // o mês já está no Drive em mais de um arquivo (as partes "01-2026_parte1.pdf"…): não manda de novo, mas liga o mês ao
            // que tem o mês dentro, para o ícone do Drive aparecer ao lado do importado (Vitor, 15/12/2026, na 429: Santander 01 a 03)
            const doBanco = [...(r.arquivo ? [r.arquivo] : []), ...r.candidatos.filter(c => c.daCompetencia)].filter(c => x.arquivoDoBanco(c, conta));
            const certo = doBanco.length ? await conferidoNoMes(linha, p.mes, doBanco.slice(0, 4)) : null;
            // (o vm desta chamada é o de antes do import: espera a tela pegar o extrato e liga pelo vm de agora)
            if (certo) { await new Promise(r => setTimeout(r, 1200)); vmAgora.current.ligarMesAoDrive(linha.id, p.mes, certo.arquivo); }
            continue;
          }
          const envio = await drive.enviarAoDrive({ nome: p.nome, bytes: p.bytes }, { competencia: p.mes, codigo, cliente, ...(substituir ? { substituir } : {}) });
          if (envio) setSubindo(x => ({ ...x, [linha.id + '|' + p.mes]: { envio, em: Date.now() } }));
          mandados.push(p.mes.slice(5) + '/' + p.mes.slice(0, 4) + (substituir ? ' (o do Drive vai para SUBSTITUÍDOS)' : ''));
        }
      }
      if (mandados.length) vm.avisar('Enviado para o Drive: ' + mandados.join(', ') + ' (vai direto para a pasta do banco, em até 2 minutos)');
    } catch (e) {
      vm.avisarErro('Não enviei para o Drive' + (mandados.length ? ' (foram ' + mandados.join(', ') + ')' : ''), mensagemDeErro(e));
    } finally { setEnviando(n => n - 1); }
  }

  // enquanto manda, traz ou o ícone do Drive gira, a página não atualiza para a versão nova (Vitor, 12/11/2026: "se o processo
  // estiver rolando, bloqueie a atualização da página, para que não haja bugs")
  useOcupado(enviando > 0 || Object.keys(subindo).length > 0, 'Espere terminar de enviar ao Drive.');
  useOcupado(!!lote && !lote.pronto, 'Espere terminar de trazer do Drive.');

  const andamento: AndamentoDeExtratos | null = lote ? (() => {
    const feitos = lote.feitos.length;
    const total = lote.meses.length;
    const foi = Math.round((agora - lote.inicio) / 1000);
    const falta = feitos && !lote.pronto ? Math.round((foi / feitos) * (total - feitos)) : null;
    return {
      titulo: lote.pronto ? lote.banco + ': Drive conferido' : 'Trazendo do Drive · ' + lote.banco,
      subtitulo: lote.pronto ? 'Concluído' : tempo(foi) + (falta ? ' · falta uns ' + tempo(Math.max(1, falta)) : ''),
      pct: lote.pronto ? 100 : Math.min(99, Math.round(((feitos + 0.5) / Math.max(1, total)) * 100)),
      pronto: lote.pronto,
      // pronto, sem a linha do que está fazendo e sem o "· trazido" (Vitor, 09/10/2026): o check verde já diz
      detalhe: lote.pronto ? '' : 'Procurando o extrato de ' + lote.atual + ' no Drive',
      numeros: [
        { rotulo: 'Meses', valor: total, tom: 'info', icone: 'calendar' },
        { rotulo: 'Trazidos', valor: lote.feitos.filter(f => f.ok).length, tom: 'ok', icone: 'check' },
        { rotulo: 'Não achei', valor: lote.feitos.filter(f => !f.ok).length, tom: 'aviso', icone: 'alert' },
      ],
      passos: lote.meses.map(m => {
        const f = lote.feitos.find(x => x.mes === m);
        return { texto: m + (f && !f.ok ? ' · não está no Drive' : ''), feito: !!f, atual: !f && m === lote.atual && !lote.pronto, falhou: !!f && !f.ok };
      }),
    };
  })() : null;

  // acompanha os envios: o robô gravou (pronto), relê o mapa da pasta da empresa e liga o extrato do mês ao arquivo de lá;
  // erro, ou mais de 15 minutos sem aparecer no mapa, desiste (fica o check, como antes)
  const chavesSubindo = Object.keys(subindo).join(',');
  const { ligarMesAoDrive } = vm;
  // uma conferência por vez, e o robô relê a pasta da empresa no máximo uma vez por minuto (Vitor, 16/11/2026, na 429: "tem algo
  // rodando que travou minha aplicação" — a cada 10 s começava outra conferência sem a anterior acabar, cada uma pedindo ao robô
  // para reler a pasta inteira, até 90 s, e baixando o mapa todo de novo: com o extrato que não aparece no mapa, eram umas 9 de
  // uma vez, por até 15 minutos)
  const conferindo = useRef(false);
  const releuOMapaEm = useRef(0);
  // os bancos de agora (08/12/2026, na 49: a página recarregou no meio do envio, a conferência começou antes de os bancos
  // chegarem e ficou com a lista vazia: o arquivo já no Drive e o ícone girando 15 minutos)
  const bancosDeAgora = useRef(vm.bancos);
  useEffect(() => { bancosDeAgora.current = vm.bancos; }, [vm.bancos]);
  useEffect(() => {
    if (!chavesSubindo || !drive.situacaoDosEnvios || !acesso.entrou) return;
    let vivo = true;
    async function conferir() {
      if (conferindo.current) return;
      conferindo.current = true;
      try { await conferirAgora(); } finally { conferindo.current = false; }
    }
    async function conferirAgora() {
      const lista = Object.entries(subindo);
      const sit = await drive.situacaoDosEnvios!(lista.map(([, v]) => v.envio));
      const prontos = lista.filter(([, v]) => sit[v.envio]?.status === 'pronto');
      const sair: string[] = lista.filter(([, v]) => sit[v.envio]?.status === 'erro' || Date.now() - v.em > 15 * 60e3).map(([k]) => k);
      // o fim de cada envio vira aviso (Vitor, 19/10/2026: "bota algo pra eu saber se está arquivado no Drive")
      const rotuloDe = (k: string) => { const [banco, mes] = k.split('|'); return (bancosDeAgora.current.find(b => b.id === banco)?.nome || banco) + ' ' + mes.slice(5) + '/' + mes.slice(0, 4); };
      // (o que o robô já gravou e só não apareceu no mapa está no Drive: sai calado)
      const falharam = sair.filter(k => sit[subindo[k].envio]?.status !== 'pronto');
      const arquivados: string[] = [];
      if (prontos.length) {
        const mesesProntos = prontos.map(([k]) => k.split('|')[1]);
        const antes = await drive.pastaDoCliente(codigo, mesesProntos);
        if (antes?.raiz && drive.atualizarMapaDoCliente && Date.now() - releuOMapaEm.current > 60e3) {
          releuOMapaEm.current = Date.now();
          await drive.atualizarMapaDoCliente(antes.raiz);
        }
        const pasta = await drive.pastaDoCliente(codigo, mesesProntos);
        for (const [k] of prontos) {
          const [banco, mes] = k.split('|');
          const linha = bancosDeAgora.current.find(b => b.id === banco);
          const conta = { nome: linha?.nome || banco, marca: linha?.marca, conta: linha?.numeroConta };
          const r = x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, mes, conta);
          // (com mais de um no mês, ou o do nome sendo de outro mês, liga no que tem o mês dentro)
          const doNome = doMes(r).length ? doMes(r) : r.candidatos.filter(c => c.daCompetencia);
          const certo = linha && doNome.length ? await conferidoNoMes(linha, mes, doNome.slice(0, 4)) : null;
          if (certo) { ligarMesAoDrive(banco, mes, certo.arquivo); sair.push(k); arquivados.push(rotuloDe(k) + (sit[subindo[k].envio]?.pasta ? ' (' + sit[subindo[k].envio].pasta + ')' : '')); }
        }
      }
      if (vivo && sair.length) setSubindo(x => { const n = { ...x }; for (const k of sair) delete n[k]; return n; });
      if (vivo && arquivados.length) vm.avisar('Arquivado no Drive: ' + arquivados.join(', '));
      if (vivo && falharam.length) vm.avisarErro('Não foi para o Drive', falharam.map(rotuloDe).join(', ') + ': o robô não salvou (erro ou mais de 15 minutos). Importe o PDF de novo no mês.');
    }
    void conferir().catch(() => { /* sem o robô agora: tenta de novo */ });
    const t = setInterval(() => { void conferir().catch(() => undefined); }, 10000);
    return () => { vivo = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chavesSubindo, acesso.entrou]);

  /** o extrato do mês no mapa do Drive, sem pedir ao robô para reler (o olhinho do mês que veio do computador) */
  async function arquivoNoDrive(linha: Linha, mes: string): Promise<{ id: string; nome: string } | null> {
    const guardados = vm.lancamentosImportados(linha.id, 'banco', mes);
    if (!acesso.entrou) return null;
    const pasta = await drive.pastaDoCliente(codigo, [mes]);
    const r = x.acharExtratoNoDrive(pasta?.itens || [], pasta?.raiz || null, mes, contaDa(linha));
    // (o da outra conta do mesmo banco não serve: tenta os outros arquivos do mês; 28/12/2026, na 174)
    return r.situacao === 'achou' && r.arquivo
      ? (await conferidoNoMes(linha, mes, doMes(r).slice(0, 6), l => !x.leituraDeOutroMes(l, mes) && !x.pareceDeOutraConta(guardados, undefined, l)))?.arquivo ?? null : null;
  }

  return {
    arquivoNoDrive,
    /** o extrato do mês está subindo para o Drive (o ícone do Drive girando ao lado do check) */
    subindoAoDrive: (banco: string, mes: string) => !!subindo[banco + '|' + mes],
    exemplos: drive.exemplos,
    /** a janela do andamento do "Todos pelo Drive" (não aparece mais: o andamento fica na grade e o resumo no aviso) */
    andamento,
    /** o mês que está sendo buscado no Drive agora ('aaaa-mm'), na linha `buscando` */
    mesAtual,
    fecharAndamento: () => setLote(null),
    entrou: acesso.entrou,
    buscando,
    /** pediu para cancelar a busca de vários meses (espera o mês que está baixando) */
    cancelando,
    cancelar: () => { cancelado.current = true; setCancelando(true); },
    buscar: (linha: Linha) => { void buscar(linha); },
    subirAoDrive: (linha: Linha, fs: File[], cliente: string, meses?: string[], soOsMeses = false) => { void subirAoDrive(linha, fs, cliente, meses, soOsMeses); },
    buscarNoPeriodo: (linha: Linha, meses: string[]) => { void buscarNoPeriodo(linha, meses); },
    login: { ...login, set: (m: Partial<typeof login>) => setLogin(l => ({ ...l, ...m })), entrar: () => { void entrar(); }, fechar: () => { setPendente(null); depois.current = null; setLogin(l => ({ ...l, aberto: false })); } },
    /** pede o login do Entregas e, ao entrar, faz `f` */
    pedirLogin: (f: () => void) => { depois.current = f; setLogin(l => ({ ...l, aberto: true, erro: '' })); },
    escolha,
    usar: (a: creditor.ArquivoAchado) => { if (escolha) void usar(escolha.linha, a, [], escolha.mes, true); },
    selecionar: (linha: Linha, mes: string) => { void selecionar(linha, mes); },
    /** o navegador de pastas aberto: o título, o caminho (as migalhas), o que tem na pasta */
    navegador: navegador ? {
      titulo: navegador.linha.nome + ' · ' + navegador.mes.slice(5) + '/' + navegador.mes.slice(0, 4),
      naRaiz: navegador.pasta === navegador.raiz,
      caminho: x.caminhoAtePasta(navegador.itens, navegador.raiz, navegador.pasta),
      conteudo: x.conteudoDaPasta(navegador.itens, navegador.pasta),
    } : null,
    abrirPasta: (id: string) => setNavegador(n => (n ? { ...n, pasta: id } : n)),
    voltarPasta: () => setNavegador(n => {
      if (!n || n.pasta === n.raiz) return n;
      const atual = n.itens.find(it => it.i === n.pasta);
      return { ...n, pasta: atual?.p || n.raiz };
    }),
    escolherNoDrive: (it: creditor.ItemDrive) => {
      const n = navegador;
      if (!n) return;
      setNavegador(null);
      const caminho = [...x.caminhoAtePasta(n.itens, n.raiz, n.pasta).map(p => p.n), it.n].join(' › ');
      void usar(n.linha, { id: it.i, nome: it.n, caminho, modificado: it.m, credliquidacao: false, daCompetencia: true }, [], n.mes, true);
    },
    fecharNavegador: () => setNavegador(null),
    fecharEscolha: () => setEscolha(null),
    /** o link temporário para ver o arquivo do Drive (não guardar) */
    link: (arquivo: { id: string; nome: string }) => drive.link(arquivo.id, arquivo.nome),
  };
}
