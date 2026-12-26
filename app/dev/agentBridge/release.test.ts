import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGENT_BRIDGE_SENTINEL } from './sentinel';

const scripts = resolve(__dirname, '../../../scripts');
const { defineAgentBridge } = createRequire(import.meta.url)(join(scripts, 'agentBridge.js'));

function runGuard(...paths: string[]) {
    try {
        const output = execFileSync('node', [join(scripts, 'assert-no-agent-bridge.mjs'), ...paths], { encoding: 'utf8', stdio: 'pipe' });
        return { code: 0, output };
    } catch (error) {
        return { code: error.status, output: String(error.stderr) };
    }
}

function hasCommand(command: string) {
    try {
        execFileSync(command, ['-h'], { stdio: 'ignore' });
        return true;
    } catch (error) {
        return error.code !== 'ENOENT';
    }
}

describe('defineAgentBridge', () => {
    it('is off unless asked', () => {
        expect(defineAgentBridge({})).toBe(false);
        expect(defineAgentBridge({ production: true })).toBe(false);
    });

    it('is on for --env.agentBridge', () => {
        expect(defineAgentBridge({ agentBridge: true })).toBe(true);
    });

    it('refuses a release build, and the release flags the app adds', () => {
        expect(() => defineAgentBridge({ agentBridge: true, production: true })).toThrow(/development builds only/);
        expect(() => defineAgentBridge({ agentBridge: true, adhoc: true }, { releaseFlags: ['production', 'adhoc'] })).toThrow(/--env.adhoc/);
        expect(defineAgentBridge({ agentBridge: true, adhoc: true })).toBe(true);
    });
});

describe('assert-no-agent-bridge', () => {
    it('passes a folder without the sentinel', () => {
        const folder = mkdtempSync(join(tmpdir(), 'bridge-guard-'));
        writeFileSync(join(folder, 'bundle.js'), 'console.log("hello")');
        expect(runGuard(folder)).toMatchObject({ code: 0 });
    });

    it('fails on a file with the sentinel, deep in a folder, and names it', () => {
        const folder = mkdtempSync(join(tmpdir(), 'bridge-guard-'));
        mkdirSync(join(folder, 'app', 'chunks'), { recursive: true });
        writeFileSync(join(folder, 'app', 'chunks', 'dev.js'), `log("${AGENT_BRIDGE_SENTINEL}")`);
        const result = runGuard(folder);
        expect(result.code).toBe(1);
        expect(result.output).toContain(join(folder, 'app', 'chunks', 'dev.js'));
    });

    it.skipIf(!hasCommand('zip') || !hasCommand('unzip'))('looks inside an apk', () => {
        const folder = mkdtempSync(join(tmpdir(), 'bridge-guard-'));
        writeFileSync(join(folder, 'bundle.js'), `log("${AGENT_BRIDGE_SENTINEL}")`);
        execFileSync('zip', ['-q', 'app.apk', 'bundle.js'], { cwd: folder });
        expect(runGuard(join(folder, 'app.apk')).code).toBe(1);
    });

    it('needs a path', () => {
        expect(runGuard().code).toBe(2);
    });
});
