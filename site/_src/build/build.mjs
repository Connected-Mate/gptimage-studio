// Builds site/index.html (FR) and site/en/index.html (EN) from site/_src/project.json.
// Media blocks render only when their files exist in site/assets (see assets.mjs -> manifest.json).
import fs from 'node:fs';
import path from 'node:path';

const SITE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const S = JSON.parse(fs.readFileSync(path.join(SITE, '_src/project.json'), 'utf8'));
const M = JSON.parse(fs.readFileSync(path.join(HERE, 'manifest.json'), 'utf8'));
const BASE = 'https://connected-mate.github.io/gptimage-studio/';
const REPO = S.source_repo;
const GPTIMAGE = 'https://github.com/Connected-Mate/gptimage';
const HEISS = 'https://github.com/tristmeister/HEISS-UI';
const JAI = 'https://github.com/jasperdevs/J-AI-Studio';
const COFFEE = S.coffee.url;
const X = S.links.x;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const has = (f) => fs.existsSync(path.join(SITE, 'assets', f));

// UI strings not in the sheet (written natively per language).
const T = {
  fr: {
    locale: 'fr_FR', alt: 'en_US', skip: 'Aller au contenu', home: 'GPT Image Studio, accueil', langNav: 'Langue',
    other: 'EN', otherFull: 'English version', otherAria: 'English version',
    copyPrompt: "Copier le prompt d'installation", copied: 'Prompt copié — colle-le dans ton agent',
    github: 'Voir le code sur GitHub',
    agentTitle: 'Installe-le avec ton agent de code',
    agentLede: "Copie le prompt, colle-le dans ton agent : il fait le reste.",
    anyAgent: "ou n'importe quel agent", agentsLabel: 'Fonctionne par exemple avec ces agents',
    manual: 'Tu préfères le faire à la main ?', copyCmd: 'Copier', cmdCopied: 'Commande copiée',
    featuresTitle: 'Ce que fait le studio', featuresEyebrow: 'Fonctions',
    wbEyebrow: 'Tableau blanc',
    videoTitle: 'Le voir en action', videoEyebrow: 'Vidéo', transcript: 'Lire la transcription',
    companionEyebrow: 'Duo', companionLink: 'Découvrir gptimage',
    studioSub: 'ton studio', gptimageSub: 'pour Claude Code', shared: 'historique partagé',
    originEyebrow: "D'où il vient", kept: 'Gardé', replaced: 'Remplacé', added: 'Ajouté',
    keptItems: ["L'interface", 'La galerie', 'Le coffre privé Hidden', 'Le gestionnaire de références'],
    replacedItems: ['ComfyUI → GPT Image'],
    addedItems: ['Le tableau blanc', 'La récupération des images', "L'export des favoris", "La planche d'autocollants"],
    by: 'par', license: 'licence MIT', thanks: 'Merci à eux.',
    honestyEyebrow: 'À savoir',
    sourceTitle: 'Open source', sourceText: 'Le code est public, sous licence MIT. Lis-le, réutilise-le, propose des améliorations.',
    coffeeTitle: 'Offre-moi un café',
    coffeeText: "GPT Image Studio est gratuit et le restera : pas d'abonnement, pas de version « pro ». S'il te rend service, un café me fait plaisir et m'aide à continuer.",
    coffeeBtn: 'Offrir un café',
    faqTitle: 'Questions fréquentes',
    footNav: 'Liens utiles', releases: 'Versions', issues: 'Signaler un souci', code: 'Code source', xLabel: '@AlexCormeraie sur X', legal: 'Mentions légales',
    capsule: 'Navigation rapide', capFeatures: 'Fonctions', capFaq: 'Questions', capInstall: 'Installer',
    shotAlt: {
      'shot-references': 'La barre de saisie avec des images de référence glissées dedans',
      'shot-whiteboard': 'Le tableau blanc : des images reliées à une bulle de texte',
      'shot-favourites': 'La galerie filtrée sur les favoris, avec le bouton de téléchargement .zip',
      'shot-sheet': "La planche d'autocollants prête à imprimer",
      'shot-reuse': "Une image ouverte avec son prompt et le bouton « Use these settings »",
      'shot-presets': 'Les retouches toutes prêtes au-dessus de la barre de saisie, une référence attachée',
      'shot-gallery': 'La galerie de GPT Image Studio avec des images générées et la barre de saisie',
    },
    windowLabel: 'Capture du vrai studio',
    mascotAlt: 'La mascotte de gptimage',
  },
  en: {
    locale: 'en_US', alt: 'fr_FR', skip: 'Skip to content', home: 'GPT Image Studio, home', langNav: 'Language',
    other: 'FR', otherFull: 'Version française', otherAria: 'Version française',
    copyPrompt: 'Copy the setup prompt', copied: 'Prompt copied — paste it into your agent',
    github: 'View the code on GitHub',
    agentTitle: 'Set it up with your coding agent',
    agentLede: 'Copy the prompt, paste it into your agent: it does the rest.',
    anyAgent: 'or any agent', agentsLabel: 'Works with agents such as these',
    manual: 'Rather do it by hand?', copyCmd: 'Copy', cmdCopied: 'Command copied',
    featuresTitle: 'What the studio does', featuresEyebrow: 'Features',
    wbEyebrow: 'Whiteboard',
    videoTitle: 'See it in action', videoEyebrow: 'Video', transcript: 'Read the transcript',
    companionEyebrow: 'Better together', companionLink: 'Discover gptimage',
    studioSub: 'your studio', gptimageSub: 'for Claude Code', shared: 'shared history',
    originEyebrow: 'Where it comes from', kept: 'Kept', replaced: 'Swapped', added: 'Added',
    keptItems: ['The interface', 'The gallery', 'The Hidden vault', 'The reference manager'],
    replacedItems: ['ComfyUI → GPT Image'],
    addedItems: ['The whiteboard', 'Image recovery', 'Favourites export', 'Sticker sheets'],
    by: 'by', license: 'MIT licence', thanks: 'All credit to them.',
    honestyEyebrow: 'Good to know',
    sourceTitle: 'Open source', sourceText: 'The code is public, under the MIT licence. Read it, reuse it, suggest improvements.',
    coffeeTitle: 'Buy me a coffee',
    coffeeText: 'GPT Image Studio is free and will stay free: no subscription, no “pro” version. If it helps you, a coffee makes my day and keeps me building.',
    coffeeBtn: 'Buy a coffee',
    faqTitle: 'Frequently asked questions',
    footNav: 'Useful links', releases: 'Releases', issues: 'Report a problem', code: 'Source code', xLabel: '@AlexCormeraie on X', legal: 'Legal notice',
    capsule: 'Quick navigation', capFeatures: 'Features', capFaq: 'Questions', capInstall: 'Set up',
    shotAlt: {
      'shot-references': 'The prompt bar with reference images dropped into it',
      'shot-whiteboard': 'The whiteboard: images linked to a prompt bubble',
      'shot-favourites': 'The gallery filtered to favourites, with the .zip download button',
      'shot-sheet': 'The print-ready sticker sheet',
      'shot-reuse': 'An image open with its prompt and the “Use these settings” button',
      'shot-presets': 'The ready-made edits above the prompt bar, with a reference attached',
      'shot-gallery': 'The GPT Image Studio gallery with generated images and the prompt bar',
    },
    windowLabel: 'Screenshot of the real studio',
    mascotAlt: 'The gptimage mascot',
  },
};

// Agent chips: reuse the scaffold's SVG chips verbatim.
const scaffoldFr = fs.readFileSync(path.join(HERE, 'scaffold-index.html'), 'utf8');
const chipsFr = scaffoldFr.match(/<ul class="agents" role="list">([\s\S]*?)<\/ul>/)[1].replace(/<li class="agent agent--any">.*?<\/li>/, '');

const ICON = {
  github: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2 0-.3-.5-1.5.2-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="3"/><path d="M5 15V6a3 3 0 0 1 3-3h7"/></svg>',
  coffee: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  swap: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="M12 8v5M12 16.5v.01"/></svg>',
  restore: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
};

function picture(name, lang, { cls = '', sizes = '(min-width: 1180px) 1120px, 100vw', lazy = true, prio = false, alt } = {}, p = '') {
  const m = M[name];
  if (!m) return '';
  const a = alt ?? T[lang].shotAlt[name] ?? '';
  const webp = m.x2 ? `${p}assets/${name}.webp 1600w, ${p}assets/${name}@2x.webp 2880w` : `${p}assets/${name}.webp ${m.w}w`;
  return `<picture${cls ? ` class="${cls}"` : ''}><source type="image/webp" srcset="${webp}" sizes="${sizes}"><img src="${p}assets/${name}.jpg" width="${m.w}" height="${m.h}" alt="${esc(a)}"${lazy ? ' loading="lazy"' : ''}${prio ? ' fetchpriority="high"' : ''} decoding="async"></picture>`;
}

// Feature tiles: index in sheet.features -> screenshot + crop
const FEATURE_MEDIA = [
  { shot: 'shot-favourites', alt: 'shot-gallery', span: 'half', pos: '50% 0%', zoom: 1.12 },
  // references: the teapot in the gallery + the prompt bar with it attached as a reference (chip at the bar's right end)
  { shot: 'shot-references', span: 'half', pos: '26% 100%', zoom: 1.32 },
  // reuse: the viewer's side panel (prompt + "Use these settings"); presets: the chips + the filled prompt
  { shot: 'shot-reuse', span: 'half', pos: '100% 0%', zoom: 1.55 },
  { shot: 'shot-presets', span: 'half', pos: '50% 100%', zoom: 1.6 },
  { shot: 'shot-whiteboard', span: 'third', pos: '30% 50%', zoom: 1.45 },
  { shot: 'shot-favourites', span: 'third', pos: '45% 0%', zoom: 1.7 },
  { shot: 'shot-sheet', span: 'third', pos: '72% 18%', zoom: 1.6 },
  { shot: null, span: 'band', icon: 'restore' },
];
FEATURE_MEDIA[0].shot = 'shot-gallery';

function page(lang) {
  const t = T[lang];
  const L = (o) => o[lang];
  const p = lang === 'fr' ? '' : '../';
  const url = lang === 'fr' ? BASE : BASE + 'en/';
  const otherHref = lang === 'fr' ? 'en/' : '../';
  const otherLang = lang === 'fr' ? 'en' : 'fr';
  const title = `${S.name} — ${L(S.tagline)}`;
  const desc = L(S.description);
  const og = BASE + L(S.og_image);
  const prompt = L(S.agent_setup.prompt);
  const ex = S.extra;

  const ld = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: S.name,
    applicationCategory: S.app_category, operatingSystem: 'macOS, Windows, Linux',
    softwareRequirements: 'Node.js 20.9+, Codex CLI signed in to ChatGPT',
    description: desc, url, image: og, inLanguage: ['fr', 'en'], isAccessibleForFree: true,
    downloadUrl: REPO,
    featureList: S.features.map((f) => L(f.title)),
    publisher: { '@type': 'Organization', name: 'Connected Mate', url: 'https://connectedmate.com' },
    author: { '@type': 'Person', name: 'Alexandre Cormeraie', url: 'https://cormeraie.fr' },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    license: 'https://spdx.org/licenses/MIT.html',
    sameAs: [REPO],
    isBasedOn: { '@type': 'SoftwareSourceCode', name: 'HEISS UI', codeRepository: HEISS, author: { '@type': 'Person', name: 'Leander de Buhr' }, license: 'https://spdx.org/licenses/MIT.html' },
  };
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: S.faq.map((f) => ({ '@type': 'Question', name: L(f.q), acceptedAnswer: { '@type': 'Answer', text: L(f.a) } })),
  };
  const jsonld = (o) => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');

  // Headline: last two words in the ember-deep accent.
  const h1words = L(S.headline).split(' ');
  const h1 = `${esc(h1words.slice(0, -2).join(' '))} <span class="accent">${esc(h1words.slice(-2).join(' '))}</span>`;

  const chips = (lang === 'fr' ? chipsFr : chipsFr) + `<li class="agent agent--any"><span>${esc(t.anyAgent)}</span></li>`;

  const features = S.features.map((f, i) => {
    const fm = FEATURE_MEDIA[i];
    const media = fm.shot && M[fm.shot]
      ? `<div class="tile__media" style="--pos:${fm.pos};--zoom:${fm.zoom || 1}">${picture(fm.shot, lang, { sizes: fm.span === 'half' ? '(min-width: 900px) 580px, 100vw' : '(min-width: 900px) 380px, 100vw' }, p)}</div>`
      : '';
    const icon = !media && fm.icon ? `<span class="tile__icon">${ICON[fm.icon]}</span>` : '';
    const span = media ? fm.span : (fm.span === 'band' ? 'band' : `${fm.span} tile--plain`);
    return `<li class="tile tile--${span}" data-tile="${i + 1}">${media}${icon}<div class="tile__text"><h3>${esc(L(f.title))}</h3><p>${esc(L(f.text))}</p></div></li>`;
  }).join('\n      ');

  const wbShot = M['shot-whiteboard'] ? picture('shot-whiteboard', lang, { sizes: '(min-width: 1180px) 760px, 100vw' }, p) : '';
  const whiteboard = `
<section class="spot" id="whiteboard" aria-labelledby="wb-title" data-reveal>
  <div class="wrap spot__inner${wbShot ? '' : ' spot__inner--solo'}">
    <div class="spot__text">
      <p class="eyebrow">${esc(t.wbEyebrow)}</p>
      <h2 class="h2" id="wb-title">${esc(L(ex.whiteboard_title))}</h2>
      <p>${esc(L(ex.whiteboard_text))}</p>
    </div>
    ${wbShot ? `<figure class="window window--spot" data-window>${wbShot}</figure>` : ''}
  </div>
</section>`;

  const vid = `promo-${lang}`;
  const hasVideo = has(`${vid}.mp4`);
  let video = '';
  if (hasVideo) {
    const trFile = path.join(SITE, '_src/video/transcript.json');
    const trAll = M.transcript || (fs.existsSync(trFile) ? JSON.parse(fs.readFileSync(trFile, 'utf8')) : null);
    const tr = trAll ? (trAll[lang] || trAll) : null;
    let trHtml = '';
    if (Array.isArray(tr)) trHtml = tr.map((l) => `<p>${esc(typeof l === 'string' ? l : (l.text || ''))}</p>`).join('');
    else if (tr && typeof tr === 'object' && Array.isArray(tr.lines)) trHtml = tr.lines.map((l) => `<p>${esc(typeof l === 'string' ? l : l.text)}</p>`).join('');
    else if (typeof tr === 'string') trHtml = tr.split(/\n+/).map((l) => `<p>${esc(l)}</p>`).join('');
    video = `
<section class="wrap section" id="video" aria-labelledby="video-title" data-reveal>
  <p class="eyebrow">${esc(t.videoEyebrow)}</p>
  <h2 class="h2" id="video-title">${esc(t.videoTitle)}</h2>
  <figure class="window window--video">
    <video controls muted loop playsinline preload="none" aria-labelledby="video-title"${has(`poster-${lang}.jpg`) ? ` poster="${p}assets/poster-${lang}.jpg"` : ''} width="1920" height="1080">
      ${has(`${vid}.webm`) ? `<source src="${p}assets/${vid}.webm" type="video/webm">` : ''}
      <source src="${p}assets/${vid}.mp4" type="video/mp4">
      ${has(`${vid}.vtt`) ? `<track kind="captions" src="${p}assets/${vid}.vtt" srclang="${lang}" label="${lang === 'fr' ? 'Français' : 'English'}" default>` : ''}
    </video>
  </figure>
  ${trHtml ? `<details class="transcript"><summary>${esc(t.transcript)}</summary>${trHtml}</details>` : ''}
</section>`;
  }

  const lineage = `<ol class="lineage" role="list">
      <li><a href="${JAI}" rel="noopener"><strong>J-AI Studio</strong><span>${t.by} Jasper</span></a></li>
      <li><a href="${HEISS}" rel="noopener"><strong>HEISS UI</strong><span>${t.by} Leander de Buhr</span></a></li>
      <li aria-current="true"><span class="lineage__here"><strong>GPT Image Studio</strong><span>${esc(t.license)}</span></span></li>
    </ol>`;
  const originFirst = L(ex.origin_text).split(/(?<=\.)\s/)[0];
  const list = (title, items, cls) => `<div class="ledger__col ${cls}"><h3>${esc(title)}</h3><ul role="list">${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;

  return `<!DOCTYPE html>
<html lang="${lang}" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#faf9f7" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0b0a09" media="(prefers-color-scheme: dark)">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="fr" href="${BASE}">
<link rel="alternate" hreflang="en" href="${BASE}en/">
<link rel="alternate" hreflang="x-default" href="${BASE}">
<link rel="icon" href="${p}assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="${p}assets/icon-192.png" sizes="192x192" type="image/png">
<link rel="apple-touch-icon" href="${p}assets/apple-touch-icon.png">
<link rel="manifest" href="${p}site.webmanifest">
<link rel="preload" href="${p}assets/fonts/geist-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(S.name)}">
<meta property="og:locale" content="${t.locale}">
<meta property="og:locale:alternate" content="${t.alt}">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(L(S.og_image.alt))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${og}">
<meta name="twitter:image:alt" content="${esc(L(S.og_image.alt))}">
<link rel="stylesheet" href="${p}style.css">
<link rel="stylesheet" href="${p}motion.css">
<script>
document.documentElement.classList.replace('no-js', 'js');
${lang === 'fr' ? `try {
  var pick = localStorage.getItem('gptimage-studio-lang');
  if (!pick && /^en/i.test(navigator.language || '')) { pick = 'en'; localStorage.setItem('gptimage-studio-lang', pick); }
  if (pick === 'en') location.replace('en/' + location.search + location.hash);
} catch (e) {}` : ''}
</script>
<script type="application/ld+json">
${jsonld(ld)}
</script>
<script type="application/ld+json">
${jsonld(faqLd)}
</script>
</head>
<body>
<a class="skip" href="#content">${esc(t.skip)}</a>
<header class="wrap top" data-header>
  <a class="mark" href="./" aria-label="${esc(t.home)}"><img src="${p}assets/icon-192.png" alt="" width="32" height="32"><span>${esc(S.name)}</span></a>
  <nav class="langs" aria-label="${esc(t.langNav)}">
    ${lang === 'fr'
      ? `<span aria-current="true">FR</span><a href="en/" data-lang="en" data-lang-key="gptimage-studio-lang" hreflang="en" lang="en" aria-label="English version">EN</a>`
      : `<a href="../" data-lang="fr" data-lang-key="gptimage-studio-lang" hreflang="fr" lang="fr" aria-label="Version française">FR</a><span aria-current="true">EN</span>`}
  </nav>
</header>
<main id="content">
<section class="wrap hero" aria-labelledby="title" data-hero>
  <p class="badge" data-hero-item><span class="badge__dot" aria-hidden="true"></span>${esc(L(S.badge))}</p>
  <h1 class="display" id="title" data-hero-item>${h1}</h1>
  <p class="lede" data-hero-item>${esc(L(S.lede))}</p>
  <div class="cta" data-hero-item>
    <button class="btn btn--go btn--lg" type="button" data-copy="${esc(prompt)}" data-copied="${esc(t.copied)}">${esc(t.copyPrompt)}</button>
    <a class="btn btn--ghost btn--lg" href="${REPO}" rel="noopener">${ICON.github}<span>${esc(t.github)}</span></a>
  </div>
  <p class="fine" data-hero-item>${esc(L(ex.hero_note))}</p>
  <figure class="window window--hero" data-hero-window data-window aria-label="${esc(t.windowLabel)}">
    <div class="window__bar" aria-hidden="true"><i></i><i></i><i></i><span>localhost:8799</span></div>
    ${picture('shot-gallery', lang, { lazy: false, prio: true }, p)}
  </figure>
</section>

<section class="wrap section" id="agent" aria-labelledby="agent-title" data-reveal>
  <div class="setup">
    <div class="setup__head">
      <h2 class="h2" id="agent-title">${esc(t.agentTitle)}</h2>
      <p class="section__lede">${esc(t.agentLede)}</p>
      <button class="btn btn--go btn--lg" type="button" data-copy="${esc(prompt)}" data-copied="${esc(t.copied)}">${ICON.copy}<span>${esc(t.copyPrompt)}</span></button>
    </div>
    <ol class="setup__steps" role="list">${S.steps.map((s, i) => `<li data-step="${i + 1}"><span class="num" aria-hidden="true">${i + 1}</span>${esc(L(s))}</li>`).join('')}</ol>
    <ul class="agents" role="list" aria-label="${esc(t.agentsLabel)}">${chips}</ul>
    <div class="manual">
      <p>${esc(t.manual)} <span class="fine">${esc(L(S.platform))}</span></p>
      <div class="cmd"><code>${esc(S.install_command)}</code><button class="btn btn--chip" type="button" data-copy="${esc(S.install_command)}" data-copied="${esc(t.cmdCopied)}">${esc(t.copyCmd)}</button></div>
    </div>
  </div>
</section>

<section class="wrap section" id="features" aria-labelledby="features-title" data-reveal>
  <p class="eyebrow">${esc(t.featuresEyebrow)}</p>
  <h2 class="h2" id="features-title">${esc(t.featuresTitle)}</h2>
  <ul class="tiles" role="list">
      ${features}
  </ul>
</section>
${whiteboard}
${video}
<section class="wrap section" id="gptimage" aria-labelledby="companion-title" data-reveal>
  <div class="duo">
    <div class="duo__text">
      <p class="eyebrow">${esc(t.companionEyebrow)}</p>
      <h2 class="h2" id="companion-title">${esc(L(ex.companion_title))}</h2>
      <p>${esc(L(ex.companion_text))}</p>
      <a class="link" href="${GPTIMAGE}" rel="noopener">${esc(t.companionLink)} ${ICON.arrow}</a>
    </div>
    <div class="duo__visual" data-sync aria-hidden="true">
      <div class="duo__tile duo__tile--studio"><img src="${p}assets/icon-192.png" alt="" width="56" height="56" loading="lazy"><strong>GPT Image Studio</strong><span>${esc(t.studioSub)}</span></div>
      <div class="duo__link"><span class="duo__wire"></span><span class="duo__hub">${ICON.swap}<code>~/.gptimage/</code><small>${esc(t.shared)}</small></span><span class="duo__wire"></span></div>
      <div class="duo__tile duo__tile--gptimage">${M.mascot ? `<picture><source type="image/webp" srcset="${p}assets/gptimage-mascot.webp"><img src="${p}assets/gptimage-mascot.png" alt="" width="56" height="56" loading="lazy"></picture>` : ''}<strong>gptimage</strong><span>${esc(t.gptimageSub)}</span></div>
    </div>
  </div>
</section>

<section class="wrap section" id="origin" aria-labelledby="origin-title" data-reveal>
  <div class="origin">
    <div class="origin__head">
      <p class="eyebrow">${esc(t.originEyebrow)}</p>
      <h2 class="h2" id="origin-title">${esc(L(ex.origin_title))}</h2>
      <p>${esc(originFirst)} ${esc(t.thanks)}</p>
    </div>
    ${lineage}
    <div class="ledger">
      ${list(t.kept, t.keptItems, 'ledger__col--kept')}
      ${list(t.replaced, t.replacedItems, 'ledger__col--swap')}
      ${list(t.added, t.addedItems, 'ledger__col--added')}
    </div>
  </div>
</section>

<section class="wrap section" id="honesty" aria-labelledby="honesty-title" data-reveal>
  <div class="honest">
    <span class="honest__icon">${ICON.shield}</span>
    <div>
      <p class="eyebrow">${esc(t.honestyEyebrow)}</p>
      <h2 class="h3" id="honesty-title">${esc(L(ex.honesty_title))}</h2>
      <p>${esc(L(ex.honesty_text))}</p>
    </div>
  </div>
</section>

<section class="wrap section" aria-label="${esc(t.sourceTitle)} · ${esc(t.coffeeTitle)}" data-reveal>
  <div class="pair">
    <div class="pair__item" id="source">
      <h2 class="h3">${esc(t.sourceTitle)} <span class="tag">MIT</span></h2>
      <p>${esc(t.sourceText)}</p>
      <a class="btn btn--ghost" href="${REPO}" rel="noopener">${ICON.github}<span>${esc(t.github)}</span></a>
    </div>
    <div class="pair__item pair__item--coffee" id="coffee">
      <span class="coffee__icon">${ICON.coffee}</span>
      <h2 class="h3">${esc(t.coffeeTitle)}</h2>
      <p>${esc(t.coffeeText)}</p>
      <a class="btn btn--ember" href="${COFFEE}" rel="noopener" data-coffee>${esc(t.coffeeBtn)}</a>
    </div>
  </div>
</section>

<section class="wrap section faq" id="faq" aria-labelledby="faq-title" data-reveal>
  <h2 class="h2" id="faq-title">${esc(t.faqTitle)}</h2>
  <div class="faq__list">
    ${S.faq.map((f) => `<details class="qa"><summary>${esc(L(f.q))}</summary><p>${esc(L(f.a))}</p></details>`).join('\n    ')}
  </div>
</section>
</main>
<footer class="wrap foot">
  <a class="mark" href="./"><img src="${p}assets/icon-192.png" alt="" width="32" height="32" loading="lazy"><span>${esc(S.name)}</span></a>
  <nav aria-label="${esc(t.footNav)}"><a href="${REPO}/releases" rel="noopener">${esc(t.releases)}</a><a href="${REPO}/issues" rel="noopener">${esc(t.issues)}</a><a href="${REPO}" rel="noopener">${esc(t.code)}</a><a href="${COFFEE}" rel="noopener">${esc(t.coffeeBtn)}</a><a href="${X}" rel="noopener">${esc(t.xLabel)}</a><a href="${otherHref}" data-lang="${otherLang}" data-lang-key="gptimage-studio-lang" hreflang="${otherLang}" lang="${otherLang}">${esc(t.otherFull)}</a><a href="${L(S.legal_url)}">${esc(t.legal)}</a></nav>
  <p>© 2026 Connected Mate. ${esc(L(S.footer_note))}</p>
</footer>
<nav class="capsule" aria-label="${esc(t.capsule)}">
  <a href="#features">${esc(t.capFeatures)}</a>
  <a href="#faq">${esc(t.capFaq)}</a>
  <a class="btn btn--go" href="#agent">${esc(t.capInstall)}</a>
</nav>
<script src="${p}site.js" defer></script>
<script src="${p}motion.js" defer></script>
</body>
</html>
`;
}

fs.writeFileSync(path.join(SITE, 'index.html'), page('fr'));
fs.mkdirSync(path.join(SITE, 'en'), { recursive: true });
fs.writeFileSync(path.join(SITE, 'en/index.html'), page('en'));
for (const f of ['motion.css', 'motion.js']) if (!fs.existsSync(path.join(SITE, f))) fs.writeFileSync(path.join(SITE, f), '');
console.log('built fr + en; video:', has('promo-fr.mp4'), has('promo-en.mp4'), 'shots:', Object.keys(M).filter((k) => k.startsWith('shot-')));
