const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

// Links globais de plataformas compartilhadas da família IBOSOL (loja oficial ibo.al / ibodesk.com)
const IBOSOL_PLATFORM_STORES = {
  official_store_portal: 'https://ibo.al',
  official_files_repo: 'https://ibodesk.com',
  windows_classic_zip: 'https://ibodesk.com/iboplayerwindows.zip',
  windows_premium_zip: 'https://ibodesk.com/ibopremiumwindows.zip',
  macos_dmg: 'https://ibodesk.com/iboplayer.dmg',
  linux_snap: 'https://ibodesk.com/ibolinux.snap',
  linux_install_cmd: 'sudo snap install --dangerous ibolinux.snap',
  samsung_usb_zip: 'https://ibodesk.com/samsung.zip',
  ios_app_store: 'https://apps.apple.com/us/app/ibo-player/id1547652240',
  ios_pro_app_store: 'https://apps.apple.com/us/app/ibo-player-pro/id1669696096'
};

// Mapeamento dos 25 aplicativos oficiais de activation.iboplayer.com
// Ordenados primeiro pelos mais baratos (0.8 crédito) e depois pelos de 0.9 crédito,
// com separação clara por plataformas (android, lg, samsung, windows, macos, linux, ios, roku, vidaa).
const DEFAULT_PRODUCT_CATALOG = [
  // =========================================================================
  // FAIXA ECONÔMICA: 0.8 CRÉDITO NA ATIVEAPP (OS 6 MAIS BARATOS NO TOPO!)
  // =========================================================================
  {
    key: 'ibo_play',
    name: 'IBO Play',
    ibo_id: 'f3a1d303-60d4-4daf-8fb6-2e9884a7d8ec',
    ativeapp_id: 'a0488f5a-2b68-4dfa-bf43-7d6886616804', // PLAY IBO (0.8 crédito)
    price_credits: 0.8,
    platforms: ['android', 'lg', 'samsung'],
    primary_category: 'android_apk',
    official_website: 'https://player-ibo.com',
    alt_website: 'https://ibo-app.com',
    downloader_code: null,
    downloader_url: 'https://ibodesk.com/iboplay.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/iboplay.apk',
      android_size_mb: 18.21,
      android_package: 'com.coderscodes.iboapp',
      smart_tv_store: 'Buscar por "IBO Play" na LG Content Store / Samsung Apps',
      windows_note: 'Sem .exe nativo (use emulador Android para 0.8 créd. ou IBO Player Windows a 0.9 créd.)'
    }
  },
  {
    key: 'cr_player',
    name: 'CR Player (CR7)',
    ibo_id: '28f1ec06-d626-4ac5-9fcb-043a64b926e8',
    ativeapp_id: '934b5ff0-a0ff-4740-b686-9df998831cc7', // CR7 PLAYER (0.8 crédito)
    price_credits: 0.8,
    platforms: ['android', 'lg', 'samsung'],
    primary_category: 'android_apk',
    official_website: 'https://crtvplayer.com',
    downloader_code: null,
    downloader_url: 'https://ibodesk.com/cr7.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/cr7.apk',
      android_size_mb: 74.81,
      smart_tv_store: 'Buscar por "CR7 Player" ou "CR Player" na LG Content Store / Samsung Apps'
    }
  },
  {
    key: 'smartone_pro',
    name: 'SmartOne Pro',
    ibo_id: '1f7b6ed8-53f8-49ef-963a-9f2382cac9c0',
    ativeapp_id: '1747244659462x797061675007082500', // SMARTONE PRO (0.8 crédito)
    price_credits: 0.8,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://smartonepro.com',
    downloader_code: null,
    downloads: {
      smart_tv_store: 'Buscar por "SmartOne Pro" na LG Content Store / Samsung Apps'
    }
  },
  {
    key: 'messi_player',
    name: 'Messi Player',
    ibo_id: '190fe3fe-a320-4cb2-95eb-c925fb8c6a46',
    ativeapp_id: '0266e00c-589a-4634-8b14-db6449b50eb2', // MESSITV (0.8 crédito)
    price_credits: 0.8,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://messitvplayer.com',
    downloader_code: null,
    downloads: {
      smart_tv_store: 'Buscar por "Messi Player" ou "MessiTV" na LG Content Store / Samsung Apps'
    }
  },
  {
    key: 'hq_player',
    name: 'HQ Player (IBOTT)',
    ibo_id: '5531e814-fab4-4a67-9821-9022c4f7a32a',
    ativeapp_id: '422498c1-fe2f-467e-a6e6-c2b1a95ae63d', // HQ PLAYER (0.8 crédito)
    price_credits: 0.8,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://ibottplayer.com',
    downloader_code: null,
    downloads: {
      smart_tv_store: 'Buscar por "HQ Player" ou "IBOTT" na LG Content Store / Samsung Apps'
    }
  },
  {
    key: 'zero_player',
    name: 'Zero Player (0Player)',
    ibo_id: '64e2d536-e6ab-4b4e-be4e-bba63e581399',
    ativeapp_id: 'fa0cc8b5-4567-45de-94dc-90301b9004e0', // 0PLAYER (0.8 crédito)
    price_credits: 0.8,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://ibosol.org',
    downloader_code: null,
    downloads: {
      smart_tv_store: 'Buscar por "0Player" ou "Zero Player" na LG Content Store / Samsung Apps'
    }
  },

  // =========================================================================
  // FAIXA PADRÃO: 0.9 CRÉDITO — COM APK ANDROID & CÓDIGO DOWNLOADER (+MULTIPLATAFORMA)
  // =========================================================================
  {
    key: 'ibo_player',
    name: 'IBO Player',
    ibo_id: 'ef1d4975-a444-4392-9a45-2278757d91b7',
    ativeapp_id: '1704893631925x176586575932592640', // IBO PLAYER (modulo: IBOPLAYER)
    ativeapp_alt_id: 'de39f823-6041-4c96-b7d0-66896ced24d5', // IBO PLAYER PRO (ibosol)
    price_credits: 0.9,
    platforms: ['android', 'windows', 'macos', 'linux', 'lg', 'samsung', 'ios', 'roku', 'vidaa'],
    primary_category: 'android_downloader',
    official_website: 'https://iboplayer.com',
    downloader_code: '1171959',
    downloader_code_pro: '923441',
    downloader_code_pro_player: '6402995',
    downloader_code_login_code: '474637',
    downloader_url: 'https://ibodesk.com/iboupdate.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/iboupdate.apk',
      android_media_apk: 'https://ibodesk.com/media.apk',
      android_pro_apk: 'https://ibodesk.com/iboplayerpro.apk',
      android_pro_player_apk: 'https://ibodesk.com/iboproplayer.apk',
      android_pro_code_apk: 'https://ibodesk.com/iboprocode.apk',
      google_play: 'https://play.google.com/store/apps/details?id=com.rifftica.proplayerpulse',
      windows_classic_zip: 'https://ibodesk.com/iboplayerwindows.zip',
      windows_premium_zip: 'https://ibodesk.com/ibopremiumwindows.zip',
      macos_dmg: 'https://ibodesk.com/iboplayer.dmg',
      linux_snap: 'https://ibodesk.com/ibolinux.snap',
      ios_app_store: 'https://apps.apple.com/us/app/ibo-player/id1547652240',
      ios_pro_app_store: 'https://apps.apple.com/us/app/ibo-player-pro/id1669696096',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1078555',
      lg_webos_pro_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1203978',
      samsung_usb_zip: 'https://ibodesk.com/samsung.zip',
      roku_store: 'https://channelstore.roku.com/details/479c39d11c23123ae2aaf1af5033fb8d:173203c8e700a5f7c31f1ffd381ef421/ibo-player-gold',
      vidaa_os_store: 'https://apps.vidaa.com/web/app-detail?id=2100'
    }
  },
  {
    key: 'bob_player',
    name: 'BOB Player',
    ibo_id: '4486fbe9-66c0-436e-a5cb-6dd0eb48b88b',
    ativeapp_id: '1704894163703x920138830586853900',
    price_credits: 0.9,
    platforms: ['android', 'lg', 'samsung', 'roku', 'vidaa'],
    primary_category: 'android_downloader',
    official_website: 'https://bobplayer.com',
    downloader_code: '815778',
    downloader_url: 'https://ibodesk.com/bob.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/bob.apk',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1140697',
      roku_store: 'https://channelstore.roku.com/details/065074301dcedfed5a3e779a39457b95:33843cf723d8527d6f6d9752744dbfc5/bob-player',
      vidaa_os_store: 'https://apps.vidaa.com/web/home'
    }
  },
  {
    key: 'iboxx_player',
    name: 'IBOXX Player (IBO XPlayer)',
    ibo_id: '46e666c0-6928-44ab-9a9e-dcddd6b0983e',
    ativeapp_id: '1704895182765x400233315109389060',
    price_credits: 0.9,
    platforms: ['android', 'lg', 'samsung', 'roku'],
    primary_category: 'android_downloader',
    official_website: 'https://iboxxiptv.com',
    downloader_code: '7947185',
    downloader_url: 'https://ibodesk.com/iboxplayer.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/iboxplayer.apk',
      android_alt_apk: 'https://ibodesk.com/iboxx.apk',
      google_play: 'https://play.google.com/store/apps/details?id=com.eedvistore.iboexplayer',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1202699',
      roku_store: 'https://channelstore.roku.com/details/5fb32819984bd00d31cf400ed246fdce:ed7cca82a93e2bed80758eb606cb5a2a/ibo-xplayer'
    }
  },
  {
    key: 'king4k_player',
    name: 'King4kPlayer',
    ibo_id: 'a8564a26-6988-4981-aa18-2bf1ad7989e1',
    ativeapp_id: '1704895049376x250124185959820900',
    price_credits: 0.9,
    platforms: ['android', 'lg', 'samsung'],
    primary_category: 'android_downloader',
    official_website: 'https://king4kplayer.com',
    downloader_code: '862414',
    downloader_url: 'https://ibodesk.com/king4k.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/king4k.apk',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1185575'
    }
  },
  {
    key: 'iboss_player',
    name: 'IBOSS Player',
    ibo_id: 'f991e05b-0497-4a74-8458-1bb16a3f8e54',
    ativeapp_id: '1704895158171x532605361038624800',
    price_credits: 0.9,
    platforms: ['android', 'lg', 'samsung', 'vidaa'],
    primary_category: 'android_downloader',
    official_website: 'https://www.ibossiptv.com',
    downloader_code: '967528',
    downloader_url: 'https://ibodesk.com/iboss.apk',
    downloads: {
      android_apk: 'https://ibodesk.com/iboss.apk',
      google_play: 'https://play.google.com/store/apps/details?id=com.laalten.oochomaut',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1186254',
      vidaa_os_store: 'https://apps.vidaa.com/web/app-detail?id=2146'
    }
  },

  // =========================================================================
  // FAIXA PADRÃO: 0.9 CRÉDITO — WINDOWS PC & SMART TVs (LG / SAMSUNG)
  // =========================================================================
  {
    key: 'ibo_stb',
    name: 'IBO STB',
    ibo_id: '736fba95-5b8b-48eb-af00-e3d37d866f1b',
    ativeapp_id: '1704895947788x873604291501703700',
    price_credits: 0.9,
    platforms: ['windows', 'lg', 'samsung'],
    primary_category: 'windows_and_tv',
    official_website: 'https://ibostb.com',
    downloader_code: null,
    downloader_url: 'https://ibodesk.com/ibostbwindows.zip',
    downloads: {
      windows_zip: 'https://ibodesk.com/ibostbwindows.zip',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1220869'
    }
  },
  {
    key: 'all_player',
    name: 'All Player',
    ibo_id: 'ba9ab89d-bb36-4009-b948-824fb7ba2950',
    ativeapp_id: '1704894990295x988122269315709400',
    price_credits: 0.9,
    platforms: ['windows', 'lg', 'samsung'],
    primary_category: 'windows_and_tv',
    official_website: 'https://alltvplayer.com',
    downloader_code: null,
    downloader_url: 'https://ibodesk.com/allplayerwindows.zip',
    downloads: {
      windows_zip: 'https://ibodesk.com/allplayerwindows.zip',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1155425'
    }
  },
  {
    key: 'abe_player',
    name: 'ABE Player',
    ibo_id: 'b50c9aa5-a7cb-4d37-81b0-75f9de2c4343',
    ativeapp_id: '1704894804115x444997102701602200',
    price_credits: 0.9,
    platforms: ['windows', 'lg', 'samsung'],
    primary_category: 'windows_and_tv',
    official_website: 'https://abeplayertv.com',
    downloader_code: null,
    downloader_url: 'https://ibodesk.com/abewindows.zip',
    downloads: {
      windows_zip: 'https://ibodesk.com/abewindows.zip',
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1151015'
    }
  },

  // =========================================================================
  // FAIXA PADRÃO: 0.9 CRÉDITO — EXCLUSIVOS SMART TVs (LG WEBOS / SAMSUNG / VIDAA)
  // =========================================================================
  {
    key: 'duplex_tv',
    name: 'Duplex TV Player',
    ibo_id: '2537e55e-289c-4c65-9f09-4a6be7368cb1',
    ativeapp_id: '1704896176865x760521115753902200',
    price_credits: 0.9,
    platforms: ['lg', 'samsung', 'vidaa'],
    primary_category: 'smart_tv',
    official_website: 'https://duplexplayer.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1225546',
      vidaa_os_store: 'https://apps.vidaa.com/web/app-detail?id=2558'
    }
  },
  {
    key: 'family_4k',
    name: 'Family 4K Player',
    ibo_id: 'e341eaa5-9c5e-4551-8980-92c85410c28a',
    ativeapp_id: '1704895023488x529271949913521500',
    price_credits: 0.9,
    platforms: ['lg', 'samsung', 'vidaa'],
    primary_category: 'smart_tv',
    official_website: 'https://family4kplayer.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1171159',
      vidaa_os_store: 'https://apps.vidaa.com/web/home'
    }
  },
  {
    key: 'bob_premium',
    name: 'BOB Premium Player',
    ibo_id: '2e19f09f-5867-42d4-bc34-716e49ad5e9e',
    ativeapp_id: '1734554609207x320871416677848400',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://bobtvpremium.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1250094'
    }
  },
  {
    key: 'bobpro_player',
    name: 'BobPro Player',
    ibo_id: '0b80c018-7b52-4ee0-a67c-0866b21d6aa5',
    ativeapp_id: '1704895867523x991473154162058200',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://bobprotv.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1216290'
    }
  },
  {
    key: 'ibosol_player',
    name: 'IboSol Player',
    ibo_id: '8ad3ef0f-1d58-49b4-8d22-396461cd46b9',
    ativeapp_id: '1704896150364x201021945601011170',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://ibosol.org',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1222257'
    }
  },
  {
    key: 'virginia_player',
    name: 'Virginia Player',
    ibo_id: '6ee4a89c-9269-4dc4-aa9c-4c61c7b3a6b4',
    ativeapp_id: '1704894511709x548800222094748540',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://virginia-player.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1127443'
    }
  },
  {
    key: 'mac_player',
    name: 'MAC Player',
    ibo_id: '4527c7b0-eda5-4d5a-a077-67a2f9b19cd3',
    ativeapp_id: '1704894927870x303998809244658200',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://mactvplayer.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1148023'
    }
  },
  {
    key: 'ktn_player',
    name: 'KTN Player',
    ibo_id: '63b33892-3a5a-4a41-a721-cb0099f53ada',
    ativeapp_id: '1704894968941x491133316406850100',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://ktnplayer.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1152718'
    }
  },
  {
    key: 'hush_player',
    name: 'Hush Player',
    ibo_id: 'b1b1c674-e821-4e96-9f65-e7ab168f5e50',
    ativeapp_id: '1704894950223x975799163970657400',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://hushplayer.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1163807'
    }
  },
  {
    key: 'flixnet_player',
    name: 'FlixNet Player',
    ibo_id: 'ccec7eb6-fa95-469f-93b2-4377e98b2d1f',
    ativeapp_id: '1704896204745x426298278809980500',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://ibosol.org',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1225474'
    }
  },
  {
    key: 'ibo_vpn_player',
    name: 'IBO VPN PLAYER',
    ibo_id: '9340a973-e54d-4404-9913-68a4ee52d32d',
    ativeapp_id: '008e769e-1fb2-4aef-9e86-e7736621c618',
    price_credits: 0.9,
    platforms: ['lg', 'samsung'],
    primary_category: 'smart_tv',
    official_website: 'https://ibovpnplayer.com',
    downloader_code: null,
    downloads: {
      lg_webos_store: 'https://us.lgappstv.com/main/tvapp/detail?appId=1229254'
    }
  }
];

function groupProductsByPlatform(items = DEFAULT_PRODUCT_CATALOG) {
  return {
    cheapest_08_credits: {
      title: '⭐ Mais Baratos (0.8 Crédito na AtiveApp)',
      description: 'Os 6 aplicativos mais econômicos da família IBOSOL (Android APK + Smart TVs LG/Samsung).',
      items: items.filter((p) => p.price_credits === 0.8)
    },
    android_tv_and_downloader: {
      title: '📱 Android TV / TV Box / Fire Stick / Celular (Com APK Direto & Código Downloader)',
      description: 'Aplicativos que possuem arquivo .apk oficial ou código numérico para o app Downloader.',
      items: items.filter((p) => (p.platforms || []).includes('android'))
    },
    windows_macos_linux: {
      title: '💻 Computadores (Windows PC, MacOS e Linux)',
      description: 'Aplicativos com instalador nativo para Windows (.zip/.exe), MacOS (.dmg) ou Linux (.snap).',
      items: items.filter((p) =>
        (p.platforms || []).some((plat) => ['windows', 'macos', 'linux'].includes(plat))
      )
    },
    lg_samsung_smart_tv: {
      title: '📺 Smart TVs LG (WebOS) & Samsung (Tizen)',
      description: 'Disponíveis nas lojas oficiais LG Content Store e Samsung Apps (ou instalação via USB na Samsung).',
      items: items.filter((p) =>
        (p.platforms || []).some((plat) => ['lg', 'samsung'].includes(plat))
      )
    },
    roku_ios_vidaa: {
      title: '🍎 Outras Plataformas (Roku, iPhone/iPad/Apple TV e VIDAA OS)',
      description: 'Aplicativos disponíveis na Roku Channel Store, Apple App Store e TVs Hisense/Philco/Toshiba VIDAA.',
      items: items.filter((p) =>
        (p.platforms || []).some((plat) => ['roku', 'ios', 'vidaa'].includes(plat))
      )
    }
  };
}

const DEFAULT_CONFIG = {
  port: 3456,
  // Chave de proteção da SUA API (opcional: quando preenchida, exige X-API-Key ou Bearer nos outros programas)
  local_api_secret_key: '',
  ativeapp_api_key: "", // AtiveApp 100% descontinuado
  default_pin: '0000',
  default_protect_pin: true,
  default_product: 'f3a1d303-60d4-4daf-8fb6-2e9884a7d8ec', // IBO Play (0.8 crédito)
  default_playlist_name: 'TV FAST',
  default_playlist_url: '',
  default_blocked_playlist_url: 'http://bloqueado.inativo.local/lista-removida.m3u',
  // Segurança de créditos: quando true, exige confirmação explícita ou bloqueia gasto real automático sem autorização
  safe_credit_lock: true,
  // Regra dos 7 dias de teste grátis
  trial_days_required: 7,
  // Auto-scheduler para checar trials vencidos (desligado por padrão para não gastar créditos sem permissão)
  auto_activate_scheduler_enabled: false,
  // Intervalo do scheduler automático em minutos (padrão: a cada 30 min)
  auto_activate_scheduler_interval_min: 30,
  // Se o webhook da AtiveApp retornar "Incorreto" (cliente selecionou app errado), auto-detectar o app real e reenviar!
  auto_fix_wrong_app_on_webhook: true,
  // Intervalo mínimo entre requisições ao site activation.iboplayer.com (ms)
  // Rate limit oficial é 10 req/min (6000ms). Usamos 7000ms (~8.5 req/min) por segurança.
  ibo_queue_interval_ms: 7000,
  // Número máximo de tentativas automáticas em caso de falha de rede ou 429
  ibo_max_retries: 2,
  // Timeout de requisição HTTP (ms)
  http_timeout_ms: 20000,
  // Tempo de cache do check-mac para o mesmo MAC+Produto (em segundos)
  check_mac_cache_ttl_sec: 300,
  // =========================================================================
  // NOVA PRECIFICAÇÃO OFICIAL DO PAINEL: 1 CRÉDITO POR CLIENTE + TABELA PROGRESSIVA
  // =========================================================================
  // Custo de 1 crédito na AtiveApp para você comprando em volume (R$ 11,00 -> 0.8 = R$ 8,80 | 0.9 = R$ 9,90)
  credit_cost_brl: 11.0,
  // Tabela Oficial de Preços por Quantidade de Créditos / Clientes Ativos no Seu Painel:
  // - 1 a 10 créditos   = R$ 15,00 por crédito
  // - 11 a 20 créditos  = R$ 13,00 por crédito
  // - 21 a 50+ créditos = R$ 12,00 por crédito (valor mínimo cobrado)
  panel_credit_tiers: [
    { min_credits: 1, max_credits: 10, label: '1 a 10 créditos', unit_price_brl: 15.0 },
    { min_credits: 11, max_credits: 20, label: '11 a 20 créditos', unit_price_brl: 13.0 },
    { min_credits: 21, max_credits: 999999, label: '21 a 50+ créditos (Mínimo)', unit_price_brl: 12.0 }
  ],
  // Pacotes oficiais de compra de créditos na AtiveApp (seu custo de atacado)
  ativeapp_credit_packages: [
    { credits: 3, unit_price_brl: 15.0, total_brl: 45.0, cost_08_app_brl: 12.0, cost_09_app_brl: 13.5 },
    { credits: 5, unit_price_brl: 13.0, total_brl: 65.0, cost_08_app_brl: 10.4, cost_09_app_brl: 11.7 },
    { credits: 10, unit_price_brl: 13.0, total_brl: 130.0, cost_08_app_brl: 10.4, cost_09_app_brl: 11.7 },
    { credits: 20, unit_price_brl: 13.0, total_brl: 260.0, cost_08_app_brl: 10.4, cost_09_app_brl: 11.7 },
    { credits: 30, unit_price_brl: 12.0, total_brl: 360.0, cost_08_app_brl: 9.6, cost_09_app_brl: 10.8 },
    { credits: 50, unit_price_brl: 12.0, total_brl: 600.0, cost_08_app_brl: 9.6, cost_09_app_brl: 10.8 },
    { credits: 100, unit_price_brl: 11.0, total_brl: 1100.0, cost_08_app_brl: 8.8, cost_09_app_brl: 9.9 }
  ],
  // Valor base (1 a 10 créditos = R$ 15,00)
  reseller_monthly_fee_per_active_brl: 15.0,
  // Valor mínimo cobrado (21 a 50+ créditos = R$ 12,00)
  reseller_min_discounted_credit_brl: 12.0,
  // REGRA OFICIAL SIMPLIFICADA: SEMPRE 1 CRÉDITO POR CLIENTE!
  // Como o valor mínimo do crédito é R$ 12,00 e o seu custo na AtiveApp é R$ 8,80 (apps 0.8) ou R$ 9,90 (apps 0.9),
  // 1 ÚNICO CRÉDITO já paga 100% da ativação anual do app à vista no 1º mês e ainda dá lucro imediato!
  panel_credits_per_monthly_active: 1,
  panel_credits_on_app_activation_month: 1,
  zero_loss_protection: true
};

/**
 * Descobre automaticamente o valor do crédito (R$ 15, R$ 13 ou R$ 12) com base na quantidade de créditos/clientes
 */
function resolveCreditPriceByQuantity(quantity = 1) {
  const q = Math.max(1, Number(quantity) || 1);
  if (q <= 10) {
    return { quantity: q, tier_label: '1 a 10 créditos', unit_price_brl: 15.0, total_package_brl: Number((q * 15.0).toFixed(2)) };
  }
  if (q <= 20) {
    return { quantity: q, tier_label: '11 a 20 créditos', unit_price_brl: 13.0, total_package_brl: Number((q * 13.0).toFixed(2)) };
  }
  return { quantity: q, tier_label: '21 a 50+ créditos (Valor Mínimo)', unit_price_brl: 12.0, total_package_brl: Number((q * 12.0).toFixed(2)) };
}

/**
 * Calcula o custo real na AtiveApp e a margem de lucro com a NOVA REGRA:
 * - 1 Crédito por Cliente (tanto no 1º mês de ativação do app quanto nas renovações)
 * - Faixas: 1 a 10 cr = R$ 15,00 | 11 a 20 cr = R$ 13,00 | 21 a 50+ cr = R$ 12,00
 */
function calculateBillingForProduct(
  productOrInput,
  customConfig = null,
  customResellerUnitPriceBrl = null,
  creditsQuantity = null
) {
  const cfg = customConfig || loadConfig();
  const prod =
    productOrInput && typeof productOrInput === 'object' && productOrInput.ibo_id
      ? productOrInput
      : resolveProduct(productOrInput || cfg.default_product);

  const ativeappCredits = Number(prod.price_credits || 0.8);
  const creditCostBrl = Number(cfg.credit_cost_brl || 11.0); // Seu custo na AtiveApp no pacote de 100 (R$ 11,00)
  const realAppCostBrl = Number((ativeappCredits * creditCostBrl).toFixed(2)); // 0.8 * 11 = R$ 8,80 | 0.9 * 11 = R$ 9,90

  const tierFromQty = creditsQuantity ? resolveCreditPriceByQuantity(creditsQuantity) : null;
  const unitPriceBrl = Math.max(
    12.0,
    Number(
      customResellerUnitPriceBrl ||
        (tierFromQty && tierFromQty.unit_price_brl) ||
        cfg.reseller_monthly_fee_per_active_brl ||
        15.0
    )
  );

  // Regra Oficial: 1 Crédito por Cliente (sempre!)
  const creditsPerClient = 1;

  // Comparativo das 3 Faixas Oficiais do Seu Painel (R$ 15,00 | R$ 13,00 | R$ 12,00) cobrando apenas 1 crédito por cliente!
  const tiers = [
    { min_credits: 1, max_credits: 10, tier_label: '1 a 10 créditos', unit_price_brl: 15.0 },
    { min_credits: 11, max_credits: 20, tier_label: '11 a 20 créditos', unit_price_brl: 13.0 },
    { min_credits: 21, max_credits: 50, tier_label: '21 a 50 créditos (Valor Mínimo)', unit_price_brl: 12.0 }
  ].map((tier) => {
    const revMonth1 = tier.unit_price_brl; // 1 crédito por cliente
    const netMonth1At11 = Number((revMonth1 - realAppCostBrl).toFixed(2)); // Com seu custo de R$ 11/cr (R$ 8,80 no app 0.8)
    const appCostAt12 = Number((ativeappCredits * 12.0).toFixed(2));       // Com seu custo de R$ 12/cr (R$ 9,60 no app 0.8)
    const appCostAt15 = Number((ativeappCredits * 15.0).toFixed(2));       // Com seu custo de R$ 15/cr (R$ 12,00 no app 0.8)
    const netMonth1At15 = Number((revMonth1 - appCostAt15).toFixed(2));
    const net12MonthsAt11 = Number((revMonth1 * 12 - realAppCostBrl).toFixed(2));

    return {
      tier_label: tier.tier_label,
      quantity_range: `${tier.min_credits} a ${tier.max_credits} créditos`,
      credits_charged_per_client: 1,
      panel_credit_price_brl: tier.unit_price_brl,
      your_app_cost_at_11brl_package: realAppCostBrl,
      your_app_cost_at_12brl_package: appCostAt12,
      your_app_cost_at_15brl_package: appCostAt15,
      // Lucro já no 1º mês (mesmo pagando a licença de 1 ano do app com apenas 1 crédito!)
      net_profit_month_1_at_11brl_cost: netMonth1At11,
      net_profit_month_1_at_15brl_cost: netMonth1At15,
      // Do 2º ao 12º mês o app já está pago por 1 ano, então 100% do crédito é lucro!
      net_profit_months_2_to_12_per_month_brl: tier.unit_price_brl,
      net_profit_total_12_months_brl: net12MonthsAt11,
      zero_loss_guaranteed: true,
      summary: `Cobrando apenas 1 crédito (R$ ${tier.unit_price_brl.toFixed(2)}), você paga o app anual (R$ ${realAppCostBrl.toFixed(2)}) à vista e JÁ LUCRA +R$ ${netMonth1At11.toFixed(2)} no 1º mês! Do 2º ao 12º mês, lucra +R$ ${tier.unit_price_brl.toFixed(2)}/mês livre!`
    };
  });

  const netMonth1Selected = Number((unitPriceBrl - realAppCostBrl).toFixed(2));

  return {
    product_key: prod.key,
    product_name: prod.name,
    ativeapp_credits_cost: ativeappCredits,
    unit_credit_cost_brl: creditCostBrl,
    your_real_cost_brl: realAppCostBrl,
    official_rule: '1 CRÉDITO POR CLIENTE (1 a 10 cr = R$ 15,00 | 11 a 20 cr = R$ 13,00 | 21 a 50 cr = R$ 12,00)',
    selected_reseller_credit_price_brl: unitPriceBrl,
    selected_quantity_tier: tierFromQty,
    active_pricing: {
      reseller_credit_price_brl: unitPriceBrl,
      credits_per_client_month_1: creditsPerClient,
      credits_per_client_renewal: creditsPerClient,
      charge_brl_month_1: unitPriceBrl,
      charge_brl_renewal: unitPriceBrl,
      your_app_cost_brl: realAppCostBrl,
      net_profit_month_1_brl: netMonth1Selected,
      net_profit_by_month_2_brl: Number((unitPriceBrl * 2 - realAppCostBrl).toFixed(2)),
      net_profit_in_12_months_brl: Number((unitPriceBrl * 12 - realAppCostBrl).toFixed(2)),
      zero_loss_guaranteed: netMonth1Selected >= 0
    },
    tiers_by_credit_quantity: tiers,
    reseller_billing_models: {
      official_1_credit_per_client: {
        name: 'Regra Oficial: 1 Crédito por Cliente (R$ 15 / R$ 13 / R$ 12)',
        day_0_trial_cost_credits: 0,
        activation_month_panel_credits: 1,
        activation_month_charge_brl: unitPriceBrl,
        subsequent_months_panel_credits: 1,
        subsequent_months_charge_brl: unitPriceBrl,
        net_month_1_after_ativeapp_brl: netMonth1Selected,
        net_by_month_2_brl: Number((unitPriceBrl * 2 - realAppCostBrl).toFixed(2)),
        net_12_months_brl: Number((unitPriceBrl * 12 - realAppCostBrl).toFixed(2))
      }
    }
  };
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    }
  } catch (err) {
    console.error('[Config] Erro ao ler config.json:', err.message);
  }
  saveConfig(DEFAULT_CONFIG);
  return { ...DEFAULT_CONFIG };
}

function saveConfig(newConfig) {
  const merged = { ...DEFAULT_CONFIG, ...newConfig };
  const tmpFile = `${CONFIG_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(merged, null, 2), 'utf8');
  fs.renameSync(tmpFile, CONFIG_FILE);
  return merged;
}

function formatMac(mac) {
  if (!mac) return '';
  const cleaned = String(mac).replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
  const groups = cleaned.match(/.{1,2}/g) || [];
  return groups.slice(0, 6).join(':');
}

function resolveProduct(input) {
  if (!input) {
    return DEFAULT_PRODUCT_CATALOG[0];
  }
  const str = String(input).trim().toLowerCase();
  const cleanStr = str.replace(/[^a-z0-9]/g, '');
  return (
    DEFAULT_PRODUCT_CATALOG.find(
      (p) =>
        p.ibo_id.toLowerCase() === str ||
        p.ativeapp_id.toLowerCase() === str ||
        p.key.toLowerCase() === str ||
        p.key.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanStr ||
        p.name.toLowerCase() === str ||
        p.name.toLowerCase().replace(/[^a-z0-9]/g, '') === cleanStr ||
        (p.downloader_code && p.downloader_code === str)
    ) ||
    DEFAULT_PRODUCT_CATALOG.find((p) => p.name.toLowerCase().includes(str) || p.key.toLowerCase().includes(str)) || {
      key: 'custom',
      name: String(input),
      ibo_id: String(input),
      ativeapp_id: String(input),
      price_credits: null
    }
  );
}

module.exports = {
  DATA_DIR,
  IBOSOL_PLATFORM_STORES,
  DEFAULT_PRODUCT_CATALOG,
  groupProductsByPlatform,
  loadConfig,
  saveConfig,
  formatMac,
  resolveProduct,
  resolveCreditPriceByQuantity,
  calculateBillingForProduct
};
