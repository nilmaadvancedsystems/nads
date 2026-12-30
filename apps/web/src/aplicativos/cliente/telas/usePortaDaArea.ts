// ViewModel da entrada da Área do Cliente sem o link da empresa (23/12/2026; o dono: "a pessoa que ja for cliente logue por
// ela e acesse por esse site que estamos repaginando"): quem chega pelo site institucional entra com o e-mail e a senha e a
// empresa abre; com mais de uma, escolhe. Quem já está conectado neste aparelho passa direto. Os avisos nunca dizem se o
// e-mail existe. Quem não tem senha, ou esqueceu, pede o e-mail aqui mesmo (24/12/2026).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { repoAreaCliente } from '../dados/repo';
import type { ContaDoCliente } from '../dados/areaCliente';
import { linkDoWhatsapp, WHATSAPP_DO_ESCRITORIO } from '../dados/regras';
import { esquecerAsDaConta } from '../dados/perfis';
import { anotarQueMexeu, esquecerQueMexeu, marcarSoNestaVisita, mexeuEm, soNestaVisita } from '../dados/visita';
import { mostrarQueEntrou, mostrarQueErrou, type FaseDaSenha } from '../partes/movimento';
import { ehDeToque } from '../partes/useCelular';

const PEDIR_SENHA = linkDoWhatsapp(WHATSAPP_DO_ESCRITORIO) + '?text=' + encodeURIComponent('Olá! Sou cliente e não consigo entrar na Área do Cliente. A minha empresa é: ');
/** quanto a tela espera o login responder antes de mostrar o formulário */
const ESPERA_MS = 4000;

/** O que a navegação para a raiz conta para esta tela (voltou pelo Sair, fechou parada, ou pediu a tela de propósito). */
export interface VeioParaAPorta { porta?: boolean; motivo?: 'saiu' | 'parada' }

export function usePortaDaArea(veio: VeioParaAPorta | null) {
  const navegar = useNavigate();
  // celular ou tablet (toque, sem mouse): o aparelho é da pessoa. A janela estreita de um computador não conta (24/12/2026)
  const [deToque] = useState(ehDeToque);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  // no celular vem marcado (é da pessoa); no computador, não (pode ser o da loja)
  const [marcado, setMarcado] = useState<boolean | null>(null);
  const continuar = marcado ?? deToque;
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);
  const [fase, setFase] = useState<FaseDaSenha>('parada');
  // o e-mail de criar a senha: pedindo, e o endereço para onde foi pedido
  const [mandando, setMandando] = useState(false);
  const [pedidoPara, setPedidoPara] = useState('');
  // undefined = ainda conferindo se já tem alguém conectado
  const [conta, setConta] = useState<ContaDoCliente | null | undefined>(undefined);
  useEffect(() => {
    const parar = repoAreaCliente.acompanharConta(setConta);
    const espera = setTimeout(() => setConta(c => (c === undefined ? null : c)), ESPERA_MS);
    return () => { clearTimeout(espera); parar(); };
  }, []);

  const abrir = (token: string) => navegar('/cliente/' + encodeURIComponent(token), { replace: true, viewTransition: true });
  // já conectado e com uma empresa só: entra direto (menos quando a pessoa pediu esta tela, ou está entrando agora: aí o
  // entrar() abre a empresa depois do sinal de certo)
  const direta = !entrando && !veio?.porta && conta?.empresas.length === 1 ? conta.empresas[0].token : '';
  useEffect(() => { if (direta) navegar('/cliente/' + encodeURIComponent(direta), { replace: true }); }, [direta, navegar]);

  async function entrar() {
    if (entrando || mandando) return;
    if (!email.trim() || !senha) { setErro('Digite o e-mail e a senha.'); return; }
    const desde = Date.now();
    setEntrando(true); setFase('conferindo'); setErro(''); setPedidoPara('');
    // antes de entrar: a empresa que abrir já sabe se pode ficar anotada neste aparelho
    const antes = soNestaVisita();
    const horaAntes = mexeuEm();
    marcarSoNestaVisita(!continuar);
    try {
      const empresas = await repoAreaCliente.entrarSemLink(email, senha, continuar);
      await mostrarQueEntrou(desde, setFase);
      setSenha('');
      if (empresas.length === 1) { abrir(empresas[0].token); return; }
      setConta({ email: email.trim().toLowerCase(), empresas });
      setEntrando(false); setFase('parada');
    } catch (e) {
      // não entrou: a aba volta a ser o que era, com a hora que tinha (ou sem hora: a parada só conta para quem entrou aqui)
      marcarSoNestaVisita(antes);
      if (horaAntes) anotarQueMexeu(horaAntes); else esquecerQueMexeu();
      // o aviso desce junto com o balanço, e fica
      const porque = e instanceof Error ? e.message : 'Não deu para entrar agora.';
      await mostrarQueErrou(desde, f => { setFase(f); setErro(porque); });
      setErro(porque);
      setEntrando(false); setFase('parada');
    }
  }

  async function criarSenha() {
    if (entrando || mandando) return;
    setPedidoPara('');
    if (!email.trim()) { setErro('Digite o seu e-mail primeiro.'); return; }
    setMandando(true); setErro('');
    try { await repoAreaCliente.criarSenhaSemLink(email); setPedidoPara(email.trim().toLowerCase()); }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não deu para enviar agora.'); } finally { setMandando(false); }
  }

  // o mesmo Sair de dentro da Área (24/12/2026): o aparelho esquece as empresas desta pessoa, o formulário volta vazio e o
  // aviso é "Você saiu.". A marca "só nesta visita" fica até a próxima entrada (o Voltar do navegador não anota a empresa de novo)
  async function sair() {
    const dela = conta?.empresas.map(e => e.token) ?? [];
    await repoAreaCliente.sair();
    esquecerQueMexeu();
    esquecerAsDaConta(dela);
    setEmail(''); setSenha(''); setErro('');
    setConta(null);
    navegar('/cliente', { replace: true, state: { porta: true, motivo: 'saiu' } satisfies VeioParaAPorta });
  }

  return {
    conferindo: conta === undefined || !!direta,
    empresas: entrando ? [] : conta?.empresas ?? [], quem: conta?.email ?? '',
    email, mudarEmail: (v: string) => { setEmail(v); setErro(''); }, senha, mudarSenha: (v: string) => { setSenha(v); setErro(''); }, continuar, mudarContinuar: setMarcado, deToque, erro, entrando, fase,
    aviso: erro || pedidoPara ? '' : veio?.motivo === 'saiu' ? 'Você saiu.' : veio?.motivo === 'parada' ? 'A Área fechou porque ficou parada. Entre de novo.' : '',
    entrar: () => void entrar(), sair: () => void sair(), abrir,
    criarSenha: () => void criarSenha(), mandando, pedidoPara, ocupado: entrando || mandando, falarComEscritorio: PEDIR_SENHA,
  };
}
