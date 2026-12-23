// The state-level version of weather-tour.flow.mjs: the same checks, but the settings screen is reached with app.navigate and
// the unit and the theme are set with settings.set, since those steps do not test the settings UI. The chart page and the
// daily page are still reached by pressing (they test the navigation of the weather page).
// Needs the app tools of oss-weather (app/dev/agentTools.ts): i18n.lc, app.state and a `settings` route for app.navigate.
export const name = 'tour-state';

const FAHRENHEIT_UNITS = JSON.stringify({ distSmall: 'cm', distVerySmall: 'mm', uv: '', percent: '%', temp: '°F', dist: 'm', prec: 'mm', speed: 'km/h', pressure: 'hPa' });
const OPEN_TRIES = 3;
const SETTLE_MS = 2000;
const POLL_MS = 50;
const FAST_MODE = process.env.BRIDGE_FLOW_ANIMATIONS === 'off';

export default async ({ step, call, expect }) => {
    const { os } = await call('app.info');
    const back = os === 'Android' ? 'mdi-arrow-left' : 'mdi-chevron-left';
    console.log(`tour-state: animations ${FAST_MODE ? 'off (fast mode)' : 'on (as in production)'}`);
    if (FAST_MODE) {
        await step('turn the page animations off', 'app.setAnimations', false);
    }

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

    const { realTheme: initialTheme } = await call('app.state');
    await step('journal the units', 'settings.set', 'units', '{}', { restoreTo: '{}' });
    await step('journal the theme', 'settings.set', 'theme', initialTheme, { restoreTo: initialTheme });
    await expect.result('app.state', [], { realTheme: /^(light|dark|black)$/ });

    await step('open the settings', 'app.navigate', 'settings');
    await expect.text('mdi-temperature-celsius');
    await step('set °F', 'settings.set', 'units', FAHRENHEIT_UNITS, { restoreTo: '{}' });
    await eventually('the temperature unit is stored', 'settings.get', ['units', 'string'], /"temp\\":\\"°F/);
    await step('set the dark theme', 'settings.set', 'theme', 'dark', { restoreTo: initialTheme });
    await eventually('the app is dark', 'app.state', [], /"realTheme":"dark"/);
    await open('back to the weather', back, 'menu_button');

    await open('open the overflow menu', 'menu_button', 'mdi-chart-areaspline');
    await open('open the chart page', 'mdi-chart-areaspline', back);
    await open('back to the weather from the chart', back, 'menu_button');

    const lines = String(await call('screen.snapshot')).split('\n');
    const dailyRow = lines.map((line) => /@(\d+) CanvasView \[0,(\d+),(\d+),(\d+)\] tap/.exec(line)).find((match) => match && Number(match[3]) >= 300 && Number(match[4]) >= 90 && Number(match[2]) > 400);
    if (!dailyRow) {
        throw new Error('no daily row on the weather page');
    }
    await open('open the daily page', `@${dailyRow[1]}`, 'mdi-weather-sunset-up');
    await open('back to the weather from the daily page', back, 'menu_button');
};
