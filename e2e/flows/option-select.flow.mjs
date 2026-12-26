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
    for (const { title } of options) {
        if (!lines.some((line) => line.includes(`"${title}"`))) {
            throw new Error(`no row "${title}" in the snapshot`);
        }
    }
    await step('pick Beta', 'screen.press', 'Beta');
    await expect.result('ui.optionSelectResult', [3000], { picked: 'b' });
    await expect.gone('Gamma');
};
