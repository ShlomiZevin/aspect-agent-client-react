// Bundles export-chat-welcome.ts (the client's own TS, assets stubbed) and runs it with the given slugs.
const { buildSync } = require('esbuild');
const path = require('path');
const { execFileSync } = require('child_process');
const os = require('os');
const outfile = path.join(os.tmpdir(), `export-chat-welcome-${process.pid}.cjs`);
buildSync({
  entryPoints: [path.join(__dirname, 'export-chat-welcome.ts')],
  bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error',
  loader: { '.svg': 'empty', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty', '.css': 'empty', '.mp4': 'empty' },
  define: { 'import.meta.env': '{"DEV":false,"MODE":"aspect"}' },
});
process.stdout.write(execFileSync(process.execPath, [outfile, ...process.argv.slice(2)], { encoding: 'utf8' }));
