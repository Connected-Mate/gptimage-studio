import React from 'react';
import { Dices } from 'lucide-react';
import { Tip } from './components';

/** A chip shows a prompt up to its first comma; the whole prompt goes in when picked. */
const shortLabel = (text: string) => text.split(',')[0].trim();

/**
 * Prompts to start from, floating just above the prompt box while the gallery
 * is still empty and nothing is typed. Picking one fills the prompt; it waits
 * there to be sent or changed. The same chips carry the GPT Image presets
 * (presetPrompts.ts) while reference images are in the bar, with their own
 * short names.
 */
export function PromptIdeas({ prompts, onPick, onSurprise, labels, label = 'Prompts to start from' }: { prompts: string[]; onPick: (text: string, index: number) => void; onSurprise?: () => void; labels?: string[]; label?: string }) {
  if (!prompts.length) return null;
  return (
    <div className="prompt-ideas" role="group" aria-label={label} style={{ '--n': prompts.length } as React.CSSProperties}>
      {prompts.map((text, index) => (
        <Tip key={text} content={text} side="top">
          <button type="button" className="prompt-idea" style={{ '--i': index } as React.CSSProperties} onClick={() => onPick(text, index)}>
            <span>{labels?.[index] || shortLabel(text)}</span>
          </button>
        </Tip>
      ))}
      {onSurprise ? (
        <Tip content="Surprise me" side="top">
          <button type="button" className="prompt-idea is-surprise" aria-label="Surprise me" style={{ '--i': prompts.length } as React.CSSProperties} onClick={onSurprise}>
            <Dices size={17} aria-hidden="true" />
          </button>
        </Tip>
      ) : null}
    </div>
  );
}
