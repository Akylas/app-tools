// Links the shared agent skills and rules of the app-tools submodule into the consuming app's .claude/.
// Run from the app root: `node ./tools/scripts/link-agents.mjs [--list]` (also run by `yarn sync`).
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, symlinkSync, unlinkSync } from 'fs';
import { join } from 'path';

const toolsDir = './tools';
const sources = [
    { kind: 'skill', from: `${toolsDir}/.claude/skills`, to: './.claude/skills', isEntry: (dir, name) => existsSync(join(dir, name, 'SKILL.md')) },
    { kind: 'rule', from: `${toolsDir}/agents/rules`, to: './.claude/rules', isEntry: (dir, name) => name.endsWith('.md') }
];

function describe(file) {
    const frontMatter = readFileSync(file, 'utf8').split('---')[1] || '';
    const description = /^description:\s*(.+)$/m.exec(frontMatter);
    if (description) {
        return description[1];
    }
    const paths = [...frontMatter.matchAll(/^\s*-\s*"(.+)"$/gm)].map((match) => match[1]);
    return paths.length ? `when touching ${paths.join(', ')}` : '';
}

function relativeTarget(source, name) {
    // symlinks resolve from their own folder: .claude/<kind>/<name> -> ../../tools/...
    return `../../${source.from.replace('./', '')}/${name}`;
}

const listOnly = process.argv.includes('--list');

for (const source of sources) {
    if (!existsSync(source.from)) {
        continue;
    }
    const names = readdirSync(source.from).filter((name) => source.isEntry(source.from, name));
    if (!listOnly) {
        mkdirSync(source.to, { recursive: true });
    }
    for (const name of names) {
        const target = relativeTarget(source, name);
        const link = join(source.to, name);
        if (listOnly) {
            const file = source.kind === 'skill' ? join(source.from, name, 'SKILL.md') : join(source.from, name);
            console.log(`${source.kind.padEnd(5)} ${name.replace(/\.md$/, '').padEnd(22)} ${describe(file)}`);
            continue;
        }
        let existing;
        try {
            existing = lstatSync(link);
        } catch {
            existing = undefined;
        }
        if (existing && !existing.isSymbolicLink()) {
            console.log(`kept app-local ${source.kind}: ${link} (not a symlink, not touched)`);
            continue;
        }
        if (existing && readlinkSync(link) === target) {
            continue;
        }
        if (existing) {
            unlinkSync(link);
        }
        symlinkSync(target, link);
        console.log(`linked ${source.kind}: ${link} -> ${target}`);
    }
}
