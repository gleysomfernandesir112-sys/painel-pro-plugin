import { ssmediaService } from './ssmedia';

export interface FastCdnLista {
  id: string;
  id_lista?: string;
  nome: string;
  nome_lista?: string;
  descricao?: string;
  padrao?: boolean;
}

export const fastCdnApi = {
  async getListas(): Promise<FastCdnLista[]> {
    const [pkgs, bqs] = await Promise.all([
      ssmediaService.listPackages().catch(() => []),
      ssmediaService.listBouquets().catch(() => []),
    ]);
    const source = pkgs.length > 0 ? pkgs : bqs;
    if (source.length === 0) {
      return [
        { id: 'default', id_lista: 'default', nome: 'COMPLETO C/ ADULTOS', nome_lista: 'COMPLETO C/ ADULTOS', padrao: true },
      ];
    }
    return source.map((item, idx) => ({
      id: String(item.id),
      id_lista: String(item.id),
      nome: item.name,
      nome_lista: item.name,
      padrao: idx === 0,
    }));
  },

  async gerarChaveSubRevenda(username: string): Promise<{ status: string; api_key: string; chave_api?: string; token?: string; message?: string }> {
    const key = `ssm_${username}_${Math.random().toString(36).slice(2, 12)}`;
    return { status: 'success', api_key: key, chave_api: key, token: key };
  },

  async postAction(action: string, payload: Record<string, any> = {}): Promise<any> {
    return { status: 'success', action, payload };
  },
};
