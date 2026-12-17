/**
 * Prints every Intelligence client's chat welcome screen as it shows today
 * (task #127), in the editable form: the tabs and the tiles under them, built
 * by the same startTabsFromScreen the admin page's "Make the tabs editable"
 * uses. The server keeps the output (insights/services/chat-welcome-builtin.json)
 * so the chat-editor MCP can start any client's screen on its first edit
 * without moving anything on it.
 *
 *   node scripts/export-chat-welcome.cjs <slug> [<slug>...] > ../aspect-agent-server/insights/services/chat-welcome-builtin.json
 */
import { getAgentConfig } from '../src/agents/agentRegistry';
import { startTabsFromScreen, worldOf, WORLDS } from '../src/components/intelligence/chatWorlds';
import { translations } from '../src/i18n/translations';

// The built-in tab titles, for a client whose tiles are saved but whose tabs are not yet.
const out: Record<string, unknown> = {
  _worldTitles: Object.fromEntries(WORLDS.map(w => [w, { en: translations.en[`intel.world.${w}`], he: translations.he[`intel.world.${w}`] }])),
};
for (const slug of process.argv.slice(2)) {
  const tiles = getAgentConfig(slug)?.quickQuestions ?? [];
  if (!tiles.length) continue;
  const screen = startTabsFromScreen(tiles);
  // Each tile's world as the screen computes it — the server's copy of worldOf is checked against it.
  out[slug] = { ...screen, worlds: tiles.map(worldOf) };
}
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
