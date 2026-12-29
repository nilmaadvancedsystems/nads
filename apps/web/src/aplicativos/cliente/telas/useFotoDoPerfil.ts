// A foto do perfil, no alto (dados/fotoDoPerfil.ts): pôr, trocar e tirar.
import { useRetorno } from '@nads/ui';
import { useEffect, useState } from 'react';
import { guardarFotoDoPerfil, lerFotoDoPerfil } from '../dados/fotoDoPerfil';
import { fotoQuadrada, urlDaFoto } from '../partes/foto';

export function useFotoDoPerfil(token: string) {
  const { toast } = useRetorno();
  const [foto, setFoto] = useState(() => lerFotoDoPerfil(token));
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => setFoto(lerFotoDoPerfil(token)), [token]);
  const por = async (arquivo: File) => {
    setOcupado(true);
    try {
      const nova = await fotoQuadrada(arquivo);
      setFoto(nova);
      toast(guardarFotoDoPerfil(token, nova) ? 'Foto salva neste aparelho.' : 'Este navegador não guardou a foto: ela vale só até fechar a página.');
    } catch (e) { toast(e instanceof Error ? e.message : 'Não deu para abrir esta imagem.'); }
    finally { setOcupado(false); }
  };
  const tirar = () => { setFoto(null); guardarFotoDoPerfil(token, null); };
  return { foto: foto ? urlDaFoto(foto) : null, por, tirar, ocupado };
}
