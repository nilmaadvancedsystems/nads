// ViewModel da entrada do app da Área do Cliente (02/12/2026). Com empresa já aberta neste celular, o app abre direto a última
// usada (como um app: abriu, está lá). Sem nenhuma (ou com ?nova, para pôr mais uma): colar o link que o escritório mandou
// (o link inteiro, no meio da mensagem do WhatsApp, ou só o código) ou ler o QR do link; e as empresas já abertas, num toque.
// No celular, o teclado do Android segura o texto colado ("compondo") e o campo só avisa depois (02/12/2026: "não tá lendo o
// link"): o Entrar lê o que está no campo na hora, colar um link certo já entra, e o "Colar o link" lê o que está copiado.
// As empresas ficam só no celular (cliente/dados/perfis.ts), como no site.
import { areaCliente as ac } from '@nads/core';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { lerPerfis } from '../../cliente/dados/perfis';
import { lerOQueEstaCopiado } from '../dados/aparelhoDoCliente';

const iniciais = (nome: string) => nome.replace(/^\d+\s*-\s*/, '').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

export function useEntradaDoApp() {
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const pondoOutra = params.has('nova');
  const perfis = useMemo(() => [...lerPerfis()].sort((a, b) => String(b.usadoEm).localeCompare(String(a.usadoEm))), []);
  const [link, setLink] = useState('');
  const [erro, setErro] = useState('');
  const [lendoQr, setLendoQr] = useState(false);
  const abrir = (token: string) => navegar('/cliente/' + token);
  const abrirOQueVeio = (texto: string, deOnde: 'colado' | 'qr') => {
    const t = ac.tokenDoLinkColado(texto);
    if (!t) {
      setErro(deOnde === 'qr' ? 'Esse QR não é o link da sua área. Use o QR que o escritório mandou.' : 'Não achamos o link da sua área nesse texto. Cole o link inteiro que o escritório mandou.');
      return;
    }
    abrir(t);
  };
  return {
    /** com empresa no celular, o app abre direto a última usada */
    abrirDireto: !pondoOutra && perfis.length ? '/cliente/' + perfis[0].token : null,
    pondoOutra,
    perfis: perfis.map(p => ({ token: p.token, nome: p.nome, documento: p.documento, logo: p.logo || '', iniciais: iniciais(p.nome), abrir: () => abrir(p.token) })),
    link,
    setLink: (v: string) => { setLink(v); setErro(''); },
    erro,
    /** Entrar com o texto do campo (a tela passa o que está escrito nele agora) */
    entrarCom: (texto: string) => abrirOQueVeio(texto || link, 'colado'),
    /** colou no campo: se for o link da área, já entra */
    colou: (texto: string) => { if (ac.tokenDoLinkColado(texto)) abrirOQueVeio(texto, 'colado'); },
    /** o botão "Colar o link": lê o que está copiado no celular e entra */
    async colarDoCelular() {
      const texto = await lerOQueEstaCopiado();
      if (!texto.trim()) { setErro('Não achamos nada copiado. No WhatsApp, toque e segure no link e escolha Copiar.'); return; }
      setLink(texto);
      abrirOQueVeio(texto, 'colado');
    },
    podeLerQr: typeof window !== 'undefined' && 'BarcodeDetector' in window,
    lendoQr,
    abrirQr: () => { setErro(''); setLendoQr(true); },
    fecharQr: () => setLendoQr(false),
    leuQr: (texto: string) => { setLendoQr(false); abrirOQueVeio(texto, 'qr'); },
    semCamera: () => { setLendoQr(false); setErro('Não deu para usar a câmera. Cole o link que o escritório mandou.'); },
  };
}
