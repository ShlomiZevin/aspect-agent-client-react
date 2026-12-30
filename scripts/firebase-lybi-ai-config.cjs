#!/usr/bin/env node
/**
 * Writes firebase.lybi-ai.json (git-ignored): firebase.json minus the pages
 * that must not be on lybi.ai. `deploy:freeda` deploys with it.
 *
 * The security pages stay on lybi-staging.web.app only, until their facts are
 * corrected (#1021). Remove the line from HIDDEN then.
 */
const fs = require('fs');
const path = require('path');

const HIDDEN = ['lybi-site/security/**', 'lybi-site/cco/**', 'lybi-site/data-map/**', 'lybi-site/data-model/**', 'lybi-site/inside-an-organization/**']; // data-map, data-model: #1047, for Noa and Hila

const root = path.join(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
config.hosting.ignore = [...config.hosting.ignore, ...HIDDEN];
fs.writeFileSync(path.join(root, 'firebase.lybi-ai.json'), JSON.stringify(config, null, 2) + '\n');
console.log('firebase.lybi-ai.json written, hidden on lybi.ai:', HIDDEN.join(', '));
