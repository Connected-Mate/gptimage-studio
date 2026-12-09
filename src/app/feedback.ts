/**
 * Feedback goes to this project's GitHub issues: the send dialog (opened from
 * Settings, a failed image or the crash screen) opens a new issue on GitHub
 * with the fields filled in. Nothing is posted from the app: the person reads
 * it on GitHub and presses Submit there.
 */

import { githubUrl } from './constants';

export const boardUrl = `${githubUrl}/issues`;

export type FeedbackKind = 'bug' | 'idea' | 'question';

export type FeedbackDraft = {
  kind?: FeedbackKind;
  title?: string;
  body?: string;
  /** Whether the setup lines (versions, system, GPU) start switched on. Default: on for bugs. */
  withSetup?: boolean;
  /** Where it was opened from, for the dialog's wording: 'failure', 'crash', 'settings'. */
  from?: string;
};

type Listener = (draft: FeedbackDraft) => void;
const listeners = new Set<Listener>();

/** Opens the send dialog, filled in with `draft`. */
export function openFeedback(draft: FeedbackDraft = {}) {
  for (const listener of listeners) listener(draft);
}

export function subscribeFeedback(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export type FeedbackPost = { kind: FeedbackKind; title: string; body: string; setup: string; name: string; appVersion: string };
export type SentPost = { id: string; url: string };

/** Opens the filled-in GitHub issue in a new tab. Nothing is sent from here. */
export async function sendFeedback(post: FeedbackPost): Promise<SentPost> {
  const url = boardComposeUrl(post);
  // If a pop-up blocker stops it, the "Open on GitHub" button of the next step still works.
  window.open(url, '_blank', 'noopener,noreferrer');
  return { id: 'github', url };
}

/** A new GitHub issue with the fields filled in. */
export function boardComposeUrl(post: Pick<FeedbackPost, 'kind' | 'title' | 'body' | 'setup'>) {
  const kindLabel = { bug: 'Bug', idea: 'Idea', question: 'Question' }[post.kind];
  const params = new URLSearchParams({ title: `${kindLabel}: ${post.title}`.slice(0, 120) });
  // Keep the link a length every browser opens.
  const setup = post.setup ? '**Setup**\n\n```\n' + post.setup.slice(0, 1200) + '\n```' : '';
  const body = [post.body.slice(0, 2500), setup].filter(Boolean).join('\n\n');
  if (body) params.set('body', body);
  return `${boardUrl}/new?${params}`;
}

/** The HEISS UI version from the diagnostics' first line. */
export function versionFromDiagnostics(text: string) {
  return /^(?:GPT Image Studio|HEISS UI) (\S+)/.exec(text)?.[1]?.replace(/^\(unknown$/, '') || '';
}
