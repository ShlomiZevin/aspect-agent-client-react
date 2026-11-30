/** The person's own MCP link — /api/access/my-link (aspect-agent-server/access/keys.js). */

import { apiFetch } from './apiFetch';
import { accessRoot } from './store';

export interface MyLink {
  link: string | null;
  createdAt?: string;
  lastUsedAt?: string | null;
}

async function call(path: string, method: string): Promise<MyLink> {
  const res = await apiFetch(`${accessRoot()}/api/access/my-link${path}`, { method });
  if (!res.ok) throw new Error('Your link could not be read. Try again in a moment.');
  return res.json();
}

/** The link, or null when they have none. */
export const getMyLink = () => call('', 'GET');
/** The link, made on first ask. */
export const makeMyLink = () => call('', 'POST');
/** A new one; the old stops at once. */
export const replaceMyLink = () => call('/replace', 'POST');

/** The first message of a new chat. */
export const newChatText = (link: string) =>
  `Read this page first, then help me with my Lybi agents. It is my personal Lybi link:\n${link}`;

/** For a chat that is already open with the old address. */
export const openChatText = (link: string) =>
  `The Lybi address you have been using is replaced. From now on use only my personal Lybi link. Read it again now, before you continue:\n${link}`;
