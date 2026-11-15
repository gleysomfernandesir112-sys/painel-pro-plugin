# Painel PRO • Plugin para SSMedia

Plugin de gerenciamento completo no padrão **Xtream Control** para o ecossistema **SSMedia**.

O plugin roda como uma Single Page Application (SPA) 100% responsiva injetada em `/p/painel-pro/`, consumindo nativamente as APIs de autenticação, revendas, clientes, linhas, pacotes e bouquets do SSMedia.

---

## 🚀 Instalação Rápida no SSMedia

1. Baixe o arquivo **`painel-pro-plugin.json`**.
2. No painel de administração do SSMedia, acesse o menu **Plugins**.
3. Clique em **Instalar / Atualizar Plugin** e selecione o arquivo `painel-pro-plugin.json`.
4. O painel estará disponível imediatamente em:
   ```
   http://seu-servidor-ssmedia/p/painel-pro/
   ```

---

## 🎨 Personalização sem Código (`settings_schema`)

Na tela de Plugins do SSMedia, clique em **Personalizar** no card do **Painel Pro** para ajustar:

- **Nome da Marca / Painel:** Ex.: `FTV PRO`
- **Logotipo:** Upload de imagem (PNG/JPG/WebP/SVG) ou URL pública (com fallback visual inteligente automático)
- **DNS / Servidor Xtream Padrão:** Domínio DNS usado na geração de links M3U e Player STB
- **Cor Primária / Destaque:** Cor do tema (hexadecimal)
- **WhatsApp de Suporte:** Número com DDD para botão de atendimento e cobrança
- **Link do APK Android / Web Player:** URLs para entrega rápida aos clientes
- **Banner de Avisos no Topo:** Ativar e definir texto de comunicado em tempo real

---

## 🛠️ Como Compilar o Código Fonte

O frontend é desenvolvido com **React 18**, **TypeScript**, **Vite** e **Tailwind CSS**.

### 1. Instalar dependências
```bash
cd frontend
npm install
```

### 2. Compilar os assets
```bash
npm run build
```

### 3. Empacotar no manifesto do SSMedia
Execute o script em Python para gerar o `painel-pro-plugin.json`:
```bash
python3 package_plugin.py
```

---

## 📁 Estrutura do Projeto

- `painel-pro-plugin.json`: Manifesto pronto para importação no SSMedia
- `frontend/`: Código-fonte completo em React + TypeScript
  - `src/components/`: Componentes visuais (Sidebar, Modais, Cards)
  - `src/pages/`: Telas do painel (Dashboard, Clientes, Revendas, Avisos, Login)
  - `src/config/`: Sincronização em tempo real com `window.SSMedia.site`
  - `src/utils/`: Gerador M3U dinâmico e resolução de DNS
- `data/`: Estruturas de dados e definições de branding
- `server.js` / `src/`: Backend Node.js opcional para execução standalone
