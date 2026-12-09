// Timeline of the film, in seconds (30 fps). render.mjs draws it, captions.mjs writes the
// WebVTT cues from the same marks, so both always agree.
// Each `play` maps a stretch of film time onto a stretch of a recorded segment (captures/<seg>/),
// so the app plays at its real speed, sped up (typing ×2) or squeezed (the waits for GPT Image).
export const BEATS = {
  intro: { a: 0, z: 2.8 },
  ref: { a: 2.6, type: 5.6, z: 8.6 },
  gen: { a: 8.6, z: 11.0 },
  result: { a: 11.0, z: 13.4 },
  wb: { a: 13.4, z: 23.4 },
  fav: { a: 23.4, zip: 25.8, z: 27.8 },
  sheet: { a: 27.8, z: 32.6 },
  end: { a: 32.6, z: 36.2 },
};
export const DURATION = BEATS.end.z;

// [filmA, filmZ, segment, srcA, srcZ]
export const PLAY = [
  [2.6, 8.4, 'ref', 0.6, 6.4], // drag the teapot onto the prompt bar, type the change
  [8.4, 8.9, 'ref', 11.0, 11.5], // the click on Generate
  [8.9, 11.0, 'ref', 11.5, 101.5], // the real wait (90 s), squeezed
  [11.0, 13.6, 'wb', 0.05, 0.45], // the gallery with the new green teapot first
  [13.6, 19.4, 'wb', 0.45, 13.2], // whiteboard: add from the gallery, new prompt, link, type, Generate (×2.2)
  [19.4, 20.6, 'wb', 13.2, 102.5], // the real wait, squeezed
  [20.6, 22.6, 'wb', 102.5, 113.5], // the result node lands, fit everything
  [22.6, 23.6, 'wb', 113.5, 115.9],
  [23.6, 27.8, 'fav', 0.6, 9.8], // star four images, Favorites, Download (.zip), to the sticker sheet (×2.2)
  [27.8, 28.8, 'sheet', 3.6, 5.3], // the sheet
  [28.8, 32.8, 'sheet', 5.3, 11.3], // Export PDF: preparing, saving, "in your downloads"
];
