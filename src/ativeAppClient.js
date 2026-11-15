// ATIVEAPPS 100% DESCONTINUADO E REMOVIDO DO SISTEMA
// Todas as ativações são processadas diretamente via ibosolDirectClient (API Oficial IBOSOL)

class DeprecatedAtiveAppClient {
  constructor() {
    this.disabled = true;
  }

  async getBalance() {
    throw new Error('AtiveApps descontinuado. Consulte o saldo diretamente via IBOSOL API.');
  }

  async listApps() {
    return { data: [] };
  }

  async getHistory() {
    return { data: [] };
  }

  async requestActivation() {
    throw new Error('AtiveApps descontinuado. Use ibosolDirectClient.activateApp() para ativar via IBOSOL.');
  }

  async transferActivation() {
    throw new Error('AtiveApps descontinuado. Use ibosolDirectClient.switchMac() para migrar MAC.');
  }
}

module.exports = new DeprecatedAtiveAppClient();
