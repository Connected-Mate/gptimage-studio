#!/usr/bin/env node
// WebVTT captions + text transcript for the silent film.
//   node captions.mjs <vttOutDir> [<transcript.json>]
// Each cue = the text on screen, plus [what the picture shows] (the film has no sound).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPY } from './copy.mjs';
import { BEATS as B } from './beats.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SEE = {
  fr: {
    intro: 'Le logo de GPT Image Studio, une tasse fumante en pixels, apparaît sur fond noir. (L’interface de l’app est en anglais.)',
    ref: 'La galerie de l’app est ouverte. La photo d’une théière blanche à fleurs bleues glisse depuis la galerie jusqu’à la barre de saisie, qui affiche « Drop to use as reference ».',
    type: 'Zoom sur la barre de saisie : la théière y est en vignette, la phrase « Same teapot, in a sage green glaze » se tape.',
    gen: 'Clic sur le bouton d’envoi. Une case « Queued » apparaît en tête de galerie pendant que GPT Image travaille (attente accélérée).',
    result: 'La nouvelle image arrive en premier dans la galerie : la même théière, émaillée vert sauge, entourée en orange.',
    wb: 'Le tableau blanc s’ouvre. La théière verte est ajoutée depuis la galerie, à côté d’un bloc Prompt. Un lien la relie au prompt, puis « Turn this teapot into a cute sticker with a thick white border » se tape. Clic sur Generate : après l’attente accélérée, un autocollant de la théière apparaît à droite, relié au prompt.',
    fav: 'Retour à la galerie : un clic sur l’étoile de quatre images (l’autocollant théière, la théière verte, le citron, le chat).',
    zip: 'La recherche s’ouvre, le filtre Favorites ne garde que ces quatre images. Clic sur Download : elles partent en un seul fichier .zip.',
    sheet: 'Les favoris passent sur la planche d’autocollants, une page A4 blanche. Clic sur Export PDF : « Preparing », « Saving PDF », puis l’app confirme que le PDF est dans les téléchargements.',
    end: 'Écran de fin : le logo, le nom, l’adresse du site.',
  },
  en: {
    intro: 'The GPT Image Studio logo, a steaming pixel cup, appears on a black background.',
    ref: 'The app’s gallery is open. A photo of a white teapot with blue flowers is dragged from the gallery onto the prompt bar, which shows “Drop to use as reference”.',
    type: 'Zoom on the prompt bar: the teapot sits there as a thumbnail, and “Same teapot, in a sage green glaze” is typed.',
    gen: 'A click on the send button. A “Queued” tile appears first in the gallery while GPT Image works (the wait is sped up).',
    result: 'The new image lands first in the gallery: the same teapot, in a sage green glaze, outlined in orange.',
    wb: 'The whiteboard opens. The green teapot is added from the gallery, next to a Prompt block. A link joins it to the prompt, then “Turn this teapot into a cute sticker with a thick white border” is typed. A click on Generate: after the sped-up wait, a sticker of the teapot appears on the right, linked to the prompt.',
    fav: 'Back in the gallery: a click on the star of four images (the teapot sticker, the green teapot, the lemon, the cat).',
    zip: 'Search opens, the Favorites filter keeps just those four. A click on Download: they leave as one .zip file.',
    sheet: 'The favourites go onto the sticker sheet, a white A4 page. A click on Export PDF: “Preparing”, “Saving PDF”, then the app confirms the PDF is in the downloads.',
    end: 'End card: the logo, the name, the site address.',
  },
};

const ts = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:${p(Math.floor((ms % 60000) / 1000))}.${p(ms % 1000, 3)}`;
};

export function cues(lang) {
  const T = COPY[lang], S = SEE[lang];
  return [
    [0.3, B.intro.z, `${T.name}. ${T.promise}, ${T.tagline}.`, S.intro],
    [B.ref.a + 0.3, B.ref.type, `${T.ref} (${T.refNote})`, S.ref],
    [B.ref.type, B.ref.z, T.type, S.type],
    [B.gen.a, B.gen.z, `${T.gen} (${T.genNote})`, S.gen],
    [B.result.a, B.result.z, T.result, S.result],
    [B.wb.a, B.wb.z, `${T.wb} (${T.wbNote})`, S.wb],
    [B.fav.a, B.fav.zip, T.fav, S.fav],
    [B.fav.zip, B.fav.z, T.zip, S.zip],
    [B.sheet.a, B.sheet.z, T.sheet, S.sheet],
    [B.end.a, B.end.z, `${T.name}. ${T.endLine}. ${T.url} — ${T.endChips}`, S.end],
  ];
}

const out = process.argv[2] || path.join(HERE, 'renders');
fs.mkdirSync(out, { recursive: true });
const transcript = {};
for (const lang of Object.keys(COPY)) {
  const list = cues(lang);
  const vtt = list.map(([a, b, text, see], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${text}\n[${see}]`);
  fs.writeFileSync(path.join(out, `promo-${lang}.vtt`), `WEBVTT\n\n${vtt.join('\n\n')}\n`);
  transcript[lang] = list.map(([, , text, see]) => `${text} [${see}]`);
  console.log(path.join(out, `promo-${lang}.vtt`));
}
const tfile = process.argv[3] || path.join(HERE, 'transcript.json');
fs.writeFileSync(tfile, JSON.stringify(transcript, null, 2) + '\n');
console.log(tfile);
