#!/usr/bin/env python3
import json
import os

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CSS_FILE = os.path.join(SCRIPT_DIR, 'frontend', 'dist', 'assets', 'style.css')
JS_FILE = os.path.join(SCRIPT_DIR, 'frontend', 'dist', 'assets', 'plugin.js')
OUTPUT_FILE = os.path.join(SCRIPT_DIR, 'painel-pro-plugin.json')

if not os.path.exists(CSS_FILE) or not os.path.exists(JS_FILE):
    print("Erro: Os arquivos compilados não foram encontrados.")
    print("Execute primeiro: cd frontend && npm run build")
    exit(1)

with open(CSS_FILE, 'r', encoding='utf-8') as f:
    css_content = f.read()

with open(JS_FILE, 'r', encoding='utf-8') as f:
    js_content = f.read()

settings_schema = [
    {
        'key': 'brand_name',
        'label': 'Nome da Marca / Painel',
        'type': 'text',
        'default': 'FTV PRO'
    },
    {
        'key': 'logo_url',
        'label': 'Logotipo do Painel (Upload ou URL)',
        'type': 'image'
    },
    {
        'key': 'dns_server',
        'label': 'DNS / Servidor Xtream Padrão',
        'type': 'text',
        'default': 'dnspro.tv-fast.com'
    },
    {
        'key': 'primary_color',
        'label': 'Cor Primária / Destaque',
        'type': 'color',
        'default': '#3b82f6'
    },
    {
        'key': 'whatsapp_support',
        'label': 'WhatsApp de Suporte / Cobrança (Ex: 5511999999999)',
        'type': 'text',
        'default': ''
    },
    {
        'key': 'apk_url',
        'label': 'Link de Download do APK Android',
        'type': 'url',
        'default': ''
    },
    {
        'key': 'webplayer_url',
        'label': 'Link do Web Player',
        'type': 'url',
        'default': ''
    },
    {
        'key': 'announcement_text',
        'label': 'Texto do Banner de Avisos',
        'type': 'textarea',
        'default': ''
    },
    {
        'key': 'announcement_enabled',
        'label': 'Ativar Banner de Avisos no Topo',
        'type': 'boolean',
        'default': False
    }
]

plugin_manifest = {
    'id': 'painel-pro',
    'name': 'Painel Pro',
    'version': '1.0.0',
    'author': 'Comunidade',
    'description': 'Painel de Gestão Xtream Control personalizável direto pela aba de Plugins do SSMedia.',
    'settings_schema': settings_schema,
    'public_site': {
        'title': '{{site.brand_name}} • Painel de Gestão',
        'brand_name': 'FTV PRO',
        'primary_color': '#3b82f6',
        'css': css_content,
        'html': '<div id="root"></div>',
        'js': js_content
    }
}

with open(OUTPUT_FILE, 'w', encoding='utf-8') as f:
    json.dump(plugin_manifest, f, ensure_ascii=False, indent=2)

print(f"Manifesto gerado com sucesso: {OUTPUT_FILE} ({os.path.getsize(OUTPUT_FILE)} bytes)")
