#!/usr/bin/env node
// Fails when a build holds the agent bridge: run it on the bundle, app folder, .apk, .aab or .ipa of a release.
//   node tools/scripts/assert-no-agent-bridge.mjs platforms/android/app/build/outputs/bundle/release/app-release.aab
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// the same string as app/dev/agentBridge/sentinel.ts
const SENTINEL = '__AGENT_BRIDGE_PRESENT__';
const ARCHIVES = /\.(apk|aab|ipa|zip)$/i;
const MAX_BUFFER = 1024 * 1024 * 1024;

function holdsSentinel(path) {
    const content = ARCHIVES.test(path) ? execFileSync('unzip', ['-p', path], { maxBuffer: MAX_BUFFER }) : readFileSync(path);
    return content.includes(SENTINEL);
}

function* files(path) {
    if (statSync(path).isDirectory()) {
        for (const name of readdirSync(path)) {
            yield* files(join(path, name));
        }
    } else {
        yield path;
    }
}

const targets = process.argv.slice(2);
if (!targets.length) {
    console.error('usage: assert-no-agent-bridge.mjs <bundle, folder, .apk, .aab or .ipa>...');
    process.exit(2);
}
const found = [];
let scanned = 0;
for (const target of targets) {
    for (const file of files(target)) {
        scanned++;
        if (holdsSentinel(file)) {
            found.push(file);
        }
    }
}
if (found.length) {
    console.error(`the agent bridge is in this build (${SENTINEL}):\n${found.map((file) => `  ${file}`).join('\n')}`);
    process.exit(1);
}
console.log(`no agent bridge in ${scanned} file(s)`);
