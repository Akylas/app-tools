// font family → glyph → name, from the icon font maps the app builds with (see agents/agent-bridge.md)
export type IconFonts = Record<string, Record<string, string>>;

export type IconNamer = (text: string, fontFamily?: string) => string;

const PRIVATE_USE_RANGES: [number, number][] = [
    [0xe000, 0xf8ff],
    [0xf0000, 0xffffd],
    [0x100000, 0x10fffd]
];

function isPrivateUse(codePoint: number) {
    return PRIVATE_USE_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to);
}

function hex(codePoint: number) {
    return `U+${codePoint.toString(16).toUpperCase()}`;
}

// the maps are built on first use: they are big and most snapshots have no icon
export function createIconNamer(fonts?: IconFonts | (() => IconFonts)): IconNamer {
    let loaded: IconFonts | undefined;
    const getFonts = () => {
        loaded ??= (typeof fonts === 'function' ? fonts() : fonts) ?? {};
        return loaded;
    };
    return (text, fontFamily) => {
        if (!text || ![...text].some((char) => isPrivateUse(char.codePointAt(0) ?? 0))) {
            return text;
        }
        const all = getFonts();
        const own = fontFamily ? all[fontFamily] : undefined;
        return [...text]
            .map((char) => {
                const codePoint = char.codePointAt(0) ?? 0;
                if (!isPrivateUse(codePoint)) {
                    return char;
                }
                const name = own?.[char] ?? Object.values(all).find((map) => map[char])?.[char];
                return `[${name ?? hex(codePoint)}]`;
            })
            .join('');
    };
}
