/**
 * Ready-made prompts for GPT Image, offered above the prompt box while
 * reference images are in the bar. Each one works on those pictures and
 * goes in front of whatever is typed; the ones that end in a colon wait for
 * the change to be typed after them. Where it matters, each tells GPT Image
 * plainly what must stay identical.
 */
export type PresetPrompt = { label: string; text: string; count?: number };

const keep = 'Keep the subject, face, proportions, colours and framing identical';

export const presetPrompts: PresetPrompt[] = [
  { label: 'Upscale', text: `Upscale and sharpen the reference image: the same image at higher resolution and finer detail. ${keep}, and the composition, lighting and any text too. Add nothing, remove nothing, change nothing else.` },
  { label: 'Change only…', text: `Keep everything in the reference image identical. ${keep}, and the background, lighting and style too. Change only this:` },
  { label: 'New style', text: `Redraw the reference image in a new style. ${keep}, and the pose and composition too; change only the rendering style, to:` },
  { label: 'New background', text: `${keep}, and the lighting on the subject too. Replace only the background with:` },
  { label: 'New pose', text: 'The same person or object as in the reference image. Keep the identity, face, proportions, colours, clothing and materials identical; change only the pose or camera angle, to:' },
  { label: 'Product shot', text: 'A clean product shot of the object in the reference image, on a pure white seamless background, soft even studio light, a soft shadow beneath it. Keep the object\'s shape, proportions, colours, materials, labels and text identical.' },
  { label: '4 variations', text: 'A close variation of the reference image: the same idea, subject, palette and composition, with small natural differences in the details. Keep the subject recognisably the same.', count: 4 }
];

/** The prompt with `preset` in front of what was typed; a preset picked before is swapped, not stacked. */
export function withPreset(current: string, preset: PresetPrompt) {
  let typed = current.trim();
  for (const item of presetPrompts) {
    if (typed.startsWith(item.text)) { typed = typed.slice(item.text.length).trim(); break; }
  }
  return typed ? `${preset.text} ${typed}` : preset.text.endsWith(':') ? `${preset.text} ` : preset.text;
}
