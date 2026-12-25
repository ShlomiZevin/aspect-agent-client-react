/**
 * A conversation's channel as a small mark — icon + name (task #1066).
 * WhatsApp is a regular conversation with a channel; this is all that
 * tells it apart on the page.
 */

import type { ComponentType } from 'react';
import type { ConversationChannel } from '../../../types/manageConversations';
import { IconAgent, IconFlask, IconGlobe, IconWhatsApp } from '../../icons';
import { CHANNEL_NAME } from './conversationsCopy';
import s from './ConversationsPage.module.css';

const IconMic = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" /><path d="M12 18v2.5" />
  </svg>
);

const ICON: Record<ConversationChannel, ComponentType<{ size?: number }>> = {
  whatsapp: IconWhatsApp,
  web: IconGlobe,
  voice: IconMic,
  builder: IconAgent,
  simulation: IconFlask,
};

export function ChannelIcon({ channel, size = 14 }: { channel: ConversationChannel; size?: number }) {
  const I = ICON[channel];
  return <I size={size} />;
}

export function ChannelMark({ channel }: { channel: ConversationChannel | null }) {
  if (!channel) return <span className={s.muted}>—</span>;
  return (
    <span className={`${s.channel} ${s[`ch_${channel}`] || ''}`}>
      <ChannelIcon channel={channel} />
      <span>{CHANNEL_NAME[channel]}</span>
    </span>
  );
}
