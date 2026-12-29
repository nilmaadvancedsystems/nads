// ViewModel do bloco "Pessoas com senha" da janela da empresa (18/11/2026; o dono: "a area de cliente vai ter senha de
// acesso", "Uma por pessoa"; desenho em docs/acessorias/desenho-senha-por-pessoa.md): quem da empresa cliente entra na Área
// com e-mail e senha, e a chave "Exigir senha" do link. A senha a pessoa cria sozinha ("Criar ou trocar a senha" na tela de
// entrar) ou o escritório cria por ela (24/12/2026); a senha que a pessoa cria ninguém vê. Só o admin e os diretores mexem (como no link).
import { areaCliente as ac, formatos, robos } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { conversasDoWhatsapp } from '../../../robos/dados/repo';
import { erroDoTelefone, type TelefoneDaPessoa } from '../../../robos/dados/telefoneConfiavel';
import { useOperador } from '../../casca/operador';
import { contatosDoEntregas } from '../../dados/fonte';
import { useAreaCliente, useRepo, useTodosOsCadastros } from '../../dados/repo';

const ROTULO = { pronto: 'Pode entrar', esperando: 'Criando o acesso…', erro: 'Não deu certo' } as const;

const motivo = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  return /permission|insufficient/i.test(m) ? 'o banco ainda não aceita (falta publicar a regra nova)' : m;
};

export function usePessoasComSenha(codigo: number, token: string, podeMexer: boolean) {
  const repo = useAreaCliente();
  const { toast, modal } = useRetorno();
  const confirmar = (titulo: string, texto: string, acao: string) => modal<boolean>({ icone: 'alert', titulo, texto,
    botoes: [{ rotulo: 'Cancelar', valor: false, variante: 'btn-outline' }, { rotulo: acao, valor: true, variante: 'btn-primary' }] });
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const todas = repo.pessoas();
  const daEmpresa = todas.lista.filter(p => p.codigo === codigo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const senha = token ? repo.exigeSenha(token) : { carregado: true, ligado: false };
  const prontas = daEmpresa.filter(p => p.situacao === 'pronto').length;

  // o telefone confiável (29/12/2026; o dono: "coloca a opcao de colocar o numero da pessoa"): fica no contato do WhatsApp que a
  // Sona já lê (telefoneConfiavel.ts), com todas as empresas que a pessoa abre
  const zap = conversasDoWhatsapp();
  const por = useOperador().operador?.nome || 'Escritório';
  const clientes = useRepo().listarEmpresas();
  const cadastros = useTodosOsCadastros();
  const [telefone, setTelefone] = useState('');
  const [telefones, setTelefones] = useState<TelefoneDaPessoa[]>([]);
  const [releitura, setReleitura] = useState(0);
  const emails = podeMexer && token ? daEmpresa.map(p => p.email).sort().join('\n') : '';
  useEffect(() => {
    let vale = true;
    zap.telefonesDe(emails ? emails.split('\n') : []).then(l => { if (vale) setTelefones(l); }, () => undefined);
    return () => { vale = false; };
  }, [zap, emails, releitura]);
  const telefoneDe = (e: string) => telefones.find(t => t.email === e && t.empresas.some(x => x.codigo === String(codigo)));
  const empresa = (c: number) => ({ codigo: String(c), nome: clientes.find(x => x.codigo === c)?.nome || 'Cliente ' + c });
  /** as empresas que a pessoa abre: as fichas dela em todas as empresas, mais esta */
  const empresasDa = (e: string) => [...new Set([codigo, ...todas.lista.filter(p => p.email === e).map(p => p.codigo)])];
  async function confiar(numero: string, quem: string, e: string) {
    const doEntregas = await contatosDoEntregas();
    const n = robos.numeroDoWhatsapp(numero);
    const ehDele = (x: (typeof clientes)[number]) => x.codigo != null && [doEntregas.get(x.codigo)?.whatsapp, cadastros.porId.get(formatos.slug(x.nome))?.contato?.whatsapp].some(w => robos.mesmoNumero(robos.numeroDoWhatsapp(w), n));
    return zap.confiarNoTelefone({ numero, nome: quem, email: e, empresas: empresasDa(e).map(empresa), doCadastro: clientes.filter(ehDele).map(x => empresa(x.codigo as number)) }, por);
  }

  async function adicionar() {
    const problema = ac.erroDaPessoa({ nome, email }) || (telefone.trim() ? erroDoTelefone(telefone) : '');
    setErro(problema);
    if (problema || gravando) return;
    if (daEmpresa.some(p => p.email === ac.normalizarEmail(email))) { setErro('Esta pessoa já tem acesso a esta empresa.'); return; }
    setGravando(true);
    try {
      await repo.adicionarPessoa(codigo, nome, email);
      const e = ac.normalizarEmail(email);
      setNome(''); setEmail(''); setTelefone('');
      let semNumero = '';
      try {
        // quem já tem o número por outra empresa não precisa digitar de novo
        const numero = telefone.trim() || (await zap.telefonesDe([e]))[0]?.numero;
        if (numero) await confiar(numero, nome.trim(), e);
      } catch (err) { semNumero = motivo(err); }
      setReleitura(n => n + 1);
      if (semNumero) setErro('A pessoa entrou, mas o número não: ' + semNumero);
      toast('Pessoa cadastrada. O e-mail para criar a senha vai sozinho para ' + e + '.');
    } catch (e) { setErro('Não deu para cadastrar: ' + motivo(e)); } finally { setGravando(false); }
  }

  // (23/12/2026) quem entra pelo site não tem o link: a senha começa por aqui, sempre para o e-mail do cadastro
  const [mandando, setMandando] = useState('');
  async function mandarEmail(id: string, para: string) {
    if (mandando || !token) return;
    setMandando(id);
    try { await repo.mandarEmailDeSenha(token, para); toast('Pedido feito. O e-mail sai para ' + para + ' em até um minuto (no máximo 3 por dia para cada pessoa).'); }
    catch (e) { toast('Não deu para mandar: ' + motivo(e)); } finally { setMandando(''); }
  }

  // o escritório cria a senha da pessoa (24/12/2026): o campo abre embaixo dela
  const [criandoDe, setCriandoDe] = useState('');
  const [senhaNova, setSenhaNova] = useState('');
  const [erroDaSenha, setErroDaSenha] = useState('');
  const [salvandoSenha, setSalvandoSenha] = useState(false);
  const abrirSenha = (id: string) => { if (salvandoSenha) return; setCriandoDe(d => (d === id ? '' : id)); setSenhaNova(''); setErroDaSenha(''); };
  async function salvarSenha(quem: string) {
    const problema = ac.erroDaSenha(senhaNova);
    setErroDaSenha(problema);
    if (problema || salvandoSenha) return;
    setSalvandoSenha(true);
    try {
      await repo.criarSenhaDaPessoa(criandoDe, senhaNova);
      setCriandoDe(''); setSenhaNova('');
      toast('Senha criada. ' + quem + ' já pode entrar com ela.');
    } catch (e) { setErroDaSenha(e instanceof Error ? e.message : 'Não deu para criar a senha agora.'); } finally { setSalvandoSenha(false); }
  }

  // pôr, trocar ou tirar o número de quem já está na lista: o campo abre embaixo dela, como o da senha
  const [numeroDe, setNumeroDe] = useState('');
  const [numeroNovo, setNumeroNovo] = useState('');
  const [erroDoNumero, setErroDoNumero] = useState('');
  const [salvandoNumero, setSalvandoNumero] = useState(false);
  const abrirNumero = (id: string, atual: string) => { if (salvandoNumero) return; setNumeroDe(d => (d === id ? '' : id)); setNumeroNovo(atual); setErroDoNumero(''); };
  async function salvarNumero() {
    const p = daEmpresa.find(x => x.id === numeroDe);
    if (!p || salvandoNumero) return;
    const antes = telefoneDe(p.email);
    const novo = numeroNovo.trim();
    const problema = novo ? erroDoTelefone(novo) : antes ? '' : 'Escreva o número com o DDD.';
    setErroDoNumero(problema);
    if (problema) return;
    setSalvandoNumero(true);
    try {
      // primeiro o novo (se ele for de outra pessoa, o antigo continua valendo)
      if (novo) await confiar(novo, p.nome, p.email);
      if (antes && !robos.mesmoNumero(antes.numero, robos.numeroDoWhatsapp(novo))) await zap.deixarDeConfiar(antes.numero, empresasDa(p.email).map(String), por);
      setNumeroDe('');
      toast(novo ? 'Número salvo. A Sona já reconhece ' + p.nome + ' por ele.' : 'Número tirado.');
    } catch (e) { setErroDoNumero(motivo(e)); } finally { setSalvandoNumero(false); setReleitura(n => n + 1); }
  }

  async function tirar(id: string, quem: string) {
    if (!(await confirmar('Tirar o acesso de ' + quem + '?', 'A pessoa sai da Área do Cliente desta empresa na hora, mesmo se estiver com ela aberta.', 'Tirar o acesso'))) return;
    const dela = telefoneDe(daEmpresa.find(p => p.id === id)?.email ?? '');
    try { await repo.tirarPessoa(id); } catch (e) { toast('Não deu para tirar: ' + motivo(e)); return; }
    try {
      if (dela) await zap.deixarDeConfiar(dela.numero, [String(codigo)], por);
      toast('Acesso tirado.');
    } catch (e) { toast('Acesso tirado, mas o número dela continua no WhatsApp: ' + motivo(e)); }
  }

  async function mudarSenha(ligado: boolean) {
    if (!token) return;
    if (ligado && !prontas) { toast('Cadastre pelo menos uma pessoa (e espere ficar "Pode entrar") antes de exigir senha.'); return; }
    const ok = await confirmar(ligado ? 'Exigir senha neste link?' : 'Voltar a abrir sem senha?',
      ligado ? 'Daqui em diante só quem está na lista entra, com o e-mail e a senha. O link sozinho passa a pedir login.'
        : 'Quem tiver o link volta a ver a Área do Cliente sem senha.', ligado ? 'Exigir senha' : 'Abrir sem senha');
    if (!ok) return;
    try { await repo.mudarExigeSenha(token, ligado); toast(ligado ? 'Pronto: o link agora pede senha.' : 'O link voltou a abrir sem senha.'); }
    catch (e) { toast('Não deu para mudar: ' + motivo(e)); }
  }

  return {
    mostra: !!token,
    podeMexer,
    carregando: !todas.carregada,
    erroDaLista: todas.erro ? (/permission|insufficient/i.test(todas.erro) ? 'O banco ainda não deixa ver as pessoas (falta publicar a regra nova).' : 'Não consegui ler as pessoas.') : '',
    pessoas: daEmpresa.map(p => ({ id: p.id, nome: p.nome, email: p.email, situacao: ROTULO[p.situacao], tom: p.situacao === 'pronto' ? 'ok' : p.situacao === 'erro' ? 'bad' : 'neutral', erro: p.erro, pronta: p.situacao === 'pronto', criando: p.id === criandoDe, telefone: robos.numeroFormatado(telefoneDe(p.email)?.numero), comNumero: p.id === numeroDe })),
    telefone, mudarTelefone: setTelefone, abrirNumero, numeroNovo, mudarNumeroNovo: setNumeroNovo, erroDoNumero, salvandoNumero, salvarNumero: () => void salvarNumero(),
    nome, mudarNome: setNome, email, mudarEmail: setEmail, erro, gravando,
    adicionar: () => void adicionar(),
    mandando, mandarEmail: (id: string, para: string) => void mandarEmail(id, para),
    abrirSenha, senhaNova, mudarSenhaNova: setSenhaNova, erroDaSenha, salvandoSenha, salvarSenha: (quem: string) => void salvarSenha(quem),
    tirar: (id: string, quem: string) => void tirar(id, quem),
    exigeSenha: senha.ligado, senhaCarregada: senha.carregado, podeExigir: prontas > 0,
    mudarSenha: (ligado: boolean) => void mudarSenha(ligado),
  };
}
