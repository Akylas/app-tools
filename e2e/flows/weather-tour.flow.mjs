// A tour of oss-weather through its real screens: the overflow menu, the settings (a unit, the theme), the daily page and
// the chart page, with checks on the screen and on what the app derived from its settings.
// Needs the app tools of oss-weather (app/dev/agentTools.ts): i18n.lc and app.state. Works in any language: rows are
// found by the name of their icon, texts by the translation of the app.
export const name = 'weather-tour';

const FAHRENHEIT_UNITS = /"temp\\":\\"°F/;
const DARK_THEME = /"realTheme":"dark"/;
const OPEN_TRIES = 3;
const SETTLE_MS = 2000;
const POLL_MS = 50;

// The mode of the run: the page transitions animate as in production, unless BRIDGE_FLOW_ANIMATIONS=off asks for the
// fast mode (a first step turns them off, bridge.restore turns them back on)
const FAST_MODE = process.env.BRIDGE_FLOW_ANIMATIONS === 'off';

export default async ({ step, call, expect }) => {
    const { os } = await call('app.info');
    const back = os === 'Android' ? 'mdi-arrow-left' : 'mdi-chevron-left';
    console.log(`weather-tour: animations ${FAST_MODE ? 'off (fast mode)' : 'on (as in production)'}`);
    if (FAST_MODE) {
        await step('turn the page animations off', 'app.setAnimations', false);
    }

    // a press the app swallows (a list that reloads under the finger) is pressed again
    async function open(label, target, expected) {
        for (let attempt = 1; ; attempt++) {
            await step(attempt === 1 ? label : `${label} (again)`, 'screen.press', target);
            try {
                await expect.text(expected, { timeoutMs: 800 });
                return;
            } catch (error) {
                if (attempt === OPEN_TRIES) {
                    throw error;
                }
            }
        }
    }

    // the app writes a pick a moment after the press: wait for the value to match
    async function eventually(label, tool, args, expected) {
        const deadline = Date.now() + SETTLE_MS;
        let text = '';
        for (;;) {
            text = JSON.stringify(await call(tool, ...args));
            if (expected.test(text) || Date.now() > deadline) {
                break;
            }
            await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        }
        await step(label, tool, ...args);
        if (!expected.test(text)) {
            throw new Error(`${label}: expected ${tool} to match ${expected}, got ${text}`);
        }
    }

    // what the UI changes below is put back by bridge.restore. A key that does not exist yet is set to what the app uses
    // now, with the same value as restoreTo: the app hears of the restore, which a removal does not always tell it (and
    // the theme "auto" does not leave the dark theme once it was on)
    const { realTheme: initialTheme } = await call('app.state');
    await step('journal the units', 'settings.set', 'units', '{}', { restoreTo: '{}' });
    await step('journal the theme', 'settings.set', 'theme', initialTheme, { restoreTo: initialTheme });
    await expect.result('app.state', [], { realTheme: /^(light|dark|black)$/ });

    await open('open the overflow menu', 'menu_button', 'mdi-cogs');
    await open('open the settings', 'mdi-cogs', 'mdi-temperature-celsius');
    await open('open the units', 'mdi-temperature-celsius', 'mdi-thermometer');
    await open('open the temperature select', 'mdi-thermometer', '°F');
    await step('pick °F', 'screen.press', '°F');
    await eventually('the temperature unit is stored', 'settings.get', ['units', 'string'], FAHRENHEIT_UNITS);
    await open('back to the settings', back, 'mdi-cards-outline');

    const themeTitle = await call('i18n.lc', 'theme.title');
    const darkTitle = await call('i18n.lc', 'theme.dark');
    await open('open the appearance', 'mdi-cards-outline', themeTitle);
    // the modern style lists the themes as chips on the page, the classic one has a row that opens a select
    if (!String(await call('screen.snapshot')).includes(`"${darkTitle}"`)) {
        await open('open the theme select', themeTitle, darkTitle);
    }
    await step('pick the dark theme', 'screen.press', darkTitle);
    await eventually('the app is dark', 'app.state', [], DARK_THEME);
    await open('back to the settings from the appearance', back, 'mdi-cards-outline');
    await open('back to the weather', back, 'menu_button');

    await open('open the overflow menu again', 'menu_button', 'mdi-chart-areaspline');
    await open('open the chart page', 'mdi-chart-areaspline', back);
    await open('back to the weather from the chart', back, 'menu_button');

    const lines = String(await call('screen.snapshot')).split('\n');
    // a daily row is as wide as the screen, the hourly cells above it are narrow
    const dailyRow = lines.map((line) => /@(\d+) CanvasView \[0,(\d+),(\d+),(\d+)\] tap/.exec(line)).find((match) => match && Number(match[3]) >= 300 && Number(match[4]) >= 90 && Number(match[2]) > 400);
    if (!dailyRow) {
        throw new Error('no daily row on the weather page');
    }
    await open('open the daily page', `@${dailyRow[1]}`, 'mdi-weather-sunset-up');
    await open('back to the weather from the daily page', back, 'menu_button');
};
