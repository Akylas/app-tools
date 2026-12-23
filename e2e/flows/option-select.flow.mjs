// Opens the app's OptionSelect with fixed rows, checks what the snapshot shows, picks one and checks the result.
// Needs the app tools `ui.showOptionSelect` and `ui.optionSelectResult` (oss-weather: app/dev/agentTools.ts).
export const name = 'option-select';

const options = [
    { title: 'Alpha', data: 'a' },
    { title: 'Beta', data: 'b' },
    { title: 'Gamma', data: 'c' }
];

export default async ({ step, call, expect }) => {
    await step('open the dialog', 'ui.showOptionSelect', { title: 'Pick one', options, current: 'a' });
    await expect.text('Beta');
    const lines = String(await call('screen.snapshot')).split('\n');
    const rowOf = (title) => lines.findIndex((line) => line.includes(`"${title}"`));
    for (const { title } of options) {
        if (rowOf(title) < 0) {
            throw new Error(`no row "${title}" in the snapshot`);
        }
    }
    // a row is a label followed by its checkbox, the current one is checked
    if (!lines[rowOf('Alpha') + 1].includes('checked=true') || !lines[rowOf('Beta') + 1].includes('checked=false')) {
        throw new Error('the current row is not the only checked one');
    }
    await step('pick Beta', 'screen.press', 'Beta');
    await expect.result('ui.optionSelectResult', [3000], { picked: 'b' });
    await expect.gone('Gamma');
};
