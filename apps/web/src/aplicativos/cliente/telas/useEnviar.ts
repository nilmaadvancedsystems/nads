// ViewModel do enviar documento (Vitor, 16/10/2026; a janela da Central de documentos): o tipo do que está sendo mandado,
// a conferência de cada arquivo (PDF, JPG, PNG, XML ou ZIP, até 700 KB) e o que foi enviado nesta janela.
import { areaCliente as ac } from '@nads/core';
import { useRetorno } from '@nads/ui';
import { useEffect, useRef, useState } from 'react';
import { repoAreaCliente } from '../dados/repo';
import { caberNoEnvio } from '../partes/fotoDoEnvio';
import { semMovimento } from '../partes/movimento';
import { usePastaDoEnvio, type PontoSolto } from '../partes/usePastaDoEnvio';
import type { DaCasca } from './useAreaCliente';

/** o mesmo arquivo com o tipo certo pela extensão */
export const comMime = (a: File) => new File([a], a.name, { type: ac.mimeDoEnvio(a.name), lastModified: a.lastModified });

/** O que a janela já traz marcado: o "Já paguei" da guia abre com o tipo Comprovante e o prefixo do nome (plano do Acessórias, 17/11/2026, ficha comprovante-da-guia, parte A). */
export interface InicialDoEnvio { tipo?: ac.TipoDeEnvio; prefixo?: string }

export function useEnviar({ token, area }: DaCasca, inicial?: InicialDoEnvio) {
  const { toast } = useRetorno();
  // o envio do topo continua começando em "extrato"
  const [tipo, setTipo] = useState<ac.TipoDeEnvio>(inicial?.tipo ?? 'extrato');
  const [enviando, setEnviando] = useState(false);
  const [erros, setErros] = useState<string[]>([]);
  // o que foi enviado nesta janela (a lista do escritório chega pelo espelho)
  const [enviados, setEnviados] = useState<string[]>([]);

  // a folha entrando na pasta (29/12/2026)
  const pasta = usePastaDoEnvio();
  const aberta = useRef(true);
  useEffect(() => { aberta.current = true; return () => { aberta.current = false; }; }, []);

  async function enviar(escolhidos: File[], onde?: PontoSolto) {
    if (enviando || !escolhidos.length) return;
    setEnviando(true);
    // a foto grande do celular diminui sozinha até caber
    const arquivos: File[] = [];
    for (const a of escolhidos) arquivos.push(await caberNoEnvio(a));
    const problemas = arquivos.map(a => ac.erroDoEnvio({ nome: a.name, tamanho: a.size }));
    setErros(problemas.filter(Boolean));
    const bons = arquivos.filter((_, i) => !problemas[i]);
    if (!bons.length) { setEnviando(false); return; }
    try {
      void pasta.chegar(bons.map(a => a.name), onde);
      // o tipo vem da extensão: o navegador às vezes manda vazio ou octet-stream e a regra do banco recusa
      // com o prefixo da guia, cada arquivo vai com o nome "Comprovante FGTS 10-2026 - <nome>" (até 200 caracteres)
      const comNome = inicial?.prefixo ? bons.map(a => new File([a], ac.nomeComPrefixo(inicial.prefixo as string, a.name), { type: a.type, lastModified: a.lastModified })) : bons;
      // um por vez: o que já foi aparece em Enviados, mesmo que o seguinte falhe
      for (const [i, f] of comNome.map(comMime).entries()) { await repoAreaCliente.enviar(token, tipo, [f]); setEnviados(e => [...e, bons[i].name]); await pasta.entrar(); }
      // com a janela aberta, quem diz é a pasta
      if (!aberta.current || semMovimento()) toast(bons.length === 1 ? 'Recebemos o arquivo.' : 'Recebemos os ' + bons.length + ' arquivos.');
      await pasta.guardar();
    } catch (e) {
      // o banco recusou ou caiu a internet: a frase vem pronta do repositório
      const frase = (e instanceof Error ? e.message : 'Não deu para enviar agora. Tente de novo.') + (bons.length > 1 ? ' Os que já foram estão em Enviados agora; mande só os outros.' : '');
      setErros(atuais => [...atuais, frase]);
      toast(frase); // a janela pode ter sido fechada
      await pasta.falhar();
    } finally { setEnviando(false); }
  }

  return {
    cena: pasta.cena,
    limite: ac.LIMITE_DO_ENVIO,
    enviados,
    tipo, mudarTipo: setTipo, tipos: ac.TIPOS_DE_ENVIO, aceitar: ac.ACEITAR_NO_CAMPO, enviar, enviando, erros,
    recibos: area.envios, legivel: ac.tamanhoLegivel,
    rotuloDoTipo: (t: string) => ac.TIPOS_DE_ENVIO.find(x => x.valor === t)?.rotulo ?? 'Outro documento',
  };
}
