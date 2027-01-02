import preact from '@preact/preset-vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Politique de sécurité : aucun script tiers, et des échanges avec le seul script Google. */
function csp(urlApi: string): Plugin {
  const locale = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.exec(urlApi)?.[0];
  const regles = [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:", "font-src 'self'", "manifest-src 'self'", "worker-src 'self'",
    `connect-src 'self' https://script.google.com https://script.googleusercontent.com${locale ? ' ' + locale : ''}`, "base-uri 'none'", "form-action 'none'",
  ].join('; ');
  return {
    name: 'csp', apply: 'build',
    transformIndexHtml: { order: 'post', handler: (html) => html.replace('<meta charset="utf-8">', `$&\n<meta http-equiv="Content-Security-Policy" content="${regles}">`) },
  };
}

/** Variante d'essai : un autre nom, d'autres icônes et un bandeau permanent, pour ne pas la confondre avec la vraie. */
function essai(): Plugin {
  return {
    name: 'essai',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace('<title>Budget à deux</title>', '<title>Budget essai</title>')
        .replace('name="apple-mobile-web-app-title" content="Budget"', 'name="apple-mobile-web-app-title" content="Budget essai"')
        .replace('</head>', '<link rel="stylesheet" href="/essai/essai.css">\n</head>')
        .replace('<div id="app">', '<p class="essai">Version d’essai, données inventées</p>\n$&'),
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };
  const urlApi = env.VITE_API_URL ?? '';
  if (urlApi && !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$|^http:\/\/(localhost|127\.0\.0\.1)/.test(urlApi)) {
    throw new Error('VITE_API_URL doit ressembler à https://script.google.com/macros/s/…/exec');
  }
  const base = env.VITE_BASE ?? '/app-budget-maison/';
  const enEssai = env.VITE_ESSAI === '1';
  return {
    base,
    publicDir: enEssai ? 'essai/public' : 'public',
    build: { target: 'es2022', modulePreload: { polyfill: false } },
    plugins: [
      preact(),
      csp(urlApi),
      enEssai && essai(),
      VitePWA({
        registerType: 'autoUpdate', injectRegister: 'script-defer', includeAssets: ['icone.svg', 'icone-180.png'],
        workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], cleanupOutdatedCaches: true },
        manifest: {
          name: enEssai ? 'Budget essai' : 'Budget à deux', short_name: enEssai ? 'Budget essai' : 'Budget', lang: 'fr', description: 'Dépenses communes et personnelles, à deux.',
          display: 'standalone', orientation: 'portrait', start_url: base, scope: base, id: base, background_color: '#eef0fb', theme_color: '#eef0fb',
          icons: [
            { src: 'icone-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
    ],
  };
});
