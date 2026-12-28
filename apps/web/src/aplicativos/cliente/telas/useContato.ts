// ViewModel do Fale com o escritório (28/12/2026: a parede de cartões "ficou uma bosta"): escrever e mandar. O assunto começa a
// mensagem; ela sai pelo WhatsApp do escritório ou por aqui mesmo, como uma solicitação. Ao lado, os dados do escritório.
import { areaCliente as ac } from '@nads/core';
import { useEffect, useState } from 'react';
import { HORARIOS, situacaoDoEscritorio } from '../dados/expediente';
import { repoAreaCliente } from '../dados/repo';
import { empresaDaMensagem, mensagemParaSona } from '../dados/regras';
import type { DaCasca } from './useAreaCliente';

const CUIDA_DO_SETOR: Record<string, string> = {
  atendimento: 'Dúvidas em geral', fiscal: 'Notas e impostos', pessoal: 'Folha, férias e admissões', 'departamento pessoal': 'Folha, férias e admissões',
  contábil: 'Balanço e livros', contabil: 'Balanço e livros', societário: 'Contrato e alterações', financeiro: 'Honorários e boletos',
};
const ASSUNTOS = [
  { titulo: 'Guias e impostos', frase: 'Quero falar sobre uma guia.' },
  { titulo: 'Folha e funcionários', frase: 'Quero falar sobre a folha ou um funcionário.' },
  { titulo: 'Notas fiscais', frase: 'Quero falar sobre uma nota fiscal.' },
  { titulo: 'Certidões', frase: 'Preciso de uma certidão.' },
  { titulo: 'Contrato social', frase: 'Quero falar sobre o contrato social da empresa.' },
  { titulo: 'Honorários', frase: 'Quero falar sobre os honorários.' },
];
/** onde fica: o mesmo do site da contabilidade (sites/contabilidade/index.html) */
const ESCRITORIO = {
  rua: 'Travessa Martinho Rêgo, 30', cidade: 'Centro, Taiobeiras, MG',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Nilma+Contabilidade+Travessa+Martinho+R%C3%AAgo+30+Taiobeiras+MG',
};

export interface DadosDoContato { whatsapp?: string; email?: string; horario: string; setores: { nome: string; email: string }[] }

export function useContato({ token, irPara, area, copiar }: DaCasca, contato: DadosDoContato) {
  const [assunto, setAssunto] = useState('');
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  // aberto ou fechado: confere de novo a cada meio minuto
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 30000); return () => clearInterval(t); }, []);
  const situacao = situacaoDoEscritorio(agora);
  const empresa = empresaDaMensagem(area.resumo?.empresas);

  async function enviarPorAqui() {
    if (enviando) return;
    const corpo = assunto ? assunto + '\n\n' + texto.trim() : texto.trim();
    const problema = texto.trim() ? ac.erroDoNovoChamado('duvida', corpo) : 'Escreva o que você precisa.';
    setErro(problema);
    if (problema) return;
    setEnviando(true);
    try {
      const id = await repoAreaCliente.abrirChamado(token, { tipo: 'duvida', texto: corpo });
      if (id) irPara('chamados', { chamado: id });
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para enviar. Tente de novo.'); }
    finally { setEnviando(false); }
  }

  return {
    whatsapp: contato.whatsapp ?? '', email: contato.email ?? '', onde: ESCRITORIO, situacao,
    horarios: HORARIOS.map(x => ({ dias: x.dias, horas: x.horas })),
    /** quantas linhas a coluna do lado tem: elas dividem a altura da janela (contato.css) */
    linhas: (contato.whatsapp ? 1 : 0) + (contato.email ? 1 : 0) + 1 + HORARIOS.length + contato.setores.length,
    copiarWhatsapp: () => { void copiar(contato.whatsapp ?? '', 'WhatsApp'); },
    copiarEmail: () => { void copiar(contato.email ?? '', 'E-mail'); },
    copiarEndereco: () => { void copiar(ESCRITORIO.rua + ', ' + ESCRITORIO.cidade, 'Endereço'); },
    setores: contato.setores.map(s => ({
      nome: s.nome, cuida: CUIDA_DO_SETOR[s.nome.toLowerCase()] ?? '',
      email: s.email,
      /** o mesmo número para todos (a Sona atende): a mensagem já diz o setor */
      mensagem: mensagemParaSona('com o ' + (s.nome === 'Pessoal' ? 'Departamento Pessoal' : s.nome), empresa),
    })),
    assuntos: ASSUNTOS.map(a => ({ titulo: a.titulo, ativo: a.titulo === assunto })),
    /** o assunto começa a mensagem, sem apagar o que a pessoa já escreveu */
    escolherAssunto: (titulo: string) => {
      const novo = titulo === assunto ? '' : titulo;
      const intocado = !texto.trim() || ASSUNTOS.some(a => a.frase === texto.trim());
      setAssunto(novo); setErro('');
      if (intocado) setTexto(novo ? ASSUNTOS.find(a => a.titulo === novo)!.frase + ' ' : '');
    },
    texto, mudarTexto: (t: string) => { setTexto(t); setErro(''); },
    /** a mensagem do WhatsApp, com o nome da empresa */
    mensagem: ('Olá! ' + (empresa ? 'Sou da empresa ' + empresa + '. ' : '') + texto.trim()).trim(),
    enviarPorAqui: () => { void enviarPorAqui(); }, enviando, erro,
  };
}
