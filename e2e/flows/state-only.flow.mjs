// A state-level flow, like the demo of agent-bridge: it never presses through the navigation UI. Settings are flipped with
// settings.set, screens are reached with app.navigate / app.back, dialogs are opened with the ui.* tools, and everything is
// read back from the app (app.state, settings.get, the snapshot). The only presses are the rows of the dialogs it opened.
// Needs the app tools of oss-weather (app/dev/agentTools.ts). Works in any language.
export const name = 'state-only';

const SETTLE_MS = 2000;
const POLL_MS = 25;
const FAST_MODE = process.env.BRIDGE_FLOW_ANIMATIONS === 'off';

export default async ({ step, call, expect }) => {
    console.log(`state-only: animations ${FAST_MODE ? 'off (fast mode)' : 'on (as in production)'}`);
    if (FAST_MODE) {
        await step('turn the page animations off', 'app.setAnimations', false);
    }

    // the app reacts to a setting a moment after it is written: wait for the state to match, then check it as a step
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

    const initial = await call('app.state');
    const units = (temp) => JSON.stringify({ distSmall: 'cm', distVerySmall: 'mm', uv: '', percent: '%', temp, dist: 'm', prec: 'mm', speed: 'km/h', pressure: 'hPa' });

    // the keys the flow changes are journaled first: bridge.restore sets them back, and the app hears of it
    await step('journal the units', 'settings.set', 'units', '{}', { restoreTo: '{}' });
    await step('journal the theme', 'settings.set', 'theme', initial.realTheme, { restoreTo: initial.realTheme });
    await step('journal the design style', 'settings.set', 'design_style', initial.designStyle, { restoreTo: initial.designStyle });
    await step('journal the unit system', 'settings.set', 'imperial', false, { restoreTo: false });

    // 1-6: what the app derives from its settings
    await step('set the dark theme', 'settings.set', 'theme', 'dark', { restoreTo: initial.realTheme });
    await eventually('the app is dark', 'app.state', [], /"realTheme":"dark"/);
    await step('set the light theme', 'settings.set', 'theme', 'light', { restoreTo: initial.realTheme });
    await eventually('the app is light', 'app.state', [], /"realTheme":"light"/);
    const otherStyle = initial.designStyle === 'modern' ? 'classic' : 'modern';
    await step('flip the design style', 'settings.set', 'design_style', otherStyle, { restoreTo: initial.designStyle });
    await eventually('the design style changed', 'app.state', [], new RegExp(`"designStyle":"${otherStyle}"`));
    await step('use imperial units', 'settings.set', 'imperial', true, { restoreTo: false });
    await eventually('the unit system is imperial', 'app.state', [], /"imperialUnits":true/);
    await step('use metric units', 'settings.set', 'imperial', false, { restoreTo: false });
    await eventually('the unit system is metric', 'app.state', [], /"imperialUnits":false/);

    // 7-8: a custom unit
    await step('set °F', 'settings.set', 'units', units('°F'), { restoreTo: '{}' });
    await eventually('the temperature unit is stored', 'settings.get', ['units', 'string'], /"temp\\":\\"°F/);

    // 9-12: screens by route
    // the frame queues the navigations it is given: wait for each one to end
    await step('open the settings', 'app.navigate', 'settings');
    await step('wait for the page', 'app.settle');
    await expect.text('mdi-temperature-celsius');
    await step('open the units page', 'app.navigate', 'settings/units');
    await step('wait for the page', 'app.settle');
    await expect.text('mdi-thermometer');
    await step('open the appearance page', 'app.navigate', 'settings/appearance');
    await step('wait for the page', 'app.settle');
    await expect.text(await call('i18n.lc', 'theme.title'));
    await step('go back', 'app.back');
    await step('wait for the page', 'app.settle');
    await expect.text('mdi-thermometer');

    // 13-17: dialogs of the app, opened by tool
    const options = [
        { title: 'Alpha', data: 'a' },
        { title: 'Beta', data: 'b' }
    ];
    await step('open a choice dialog', 'ui.showOptionSelect', { title: 'Pick one', options, current: 'a' });
    await expect.text('Beta');
    await step('pick Beta', 'screen.press', 'Beta');
    await expect.result('ui.optionSelectResult', [3000], { picked: 'b' });
    await expect.gone('Beta');
    await step('open the theme select of the app', 'ui.selectTheme');
    const darkTitle = await call('i18n.lc', 'theme.dark');
    await expect.text(darkTitle);
    await step('pick the dark theme', 'screen.press', darkTitle);
    await eventually('the app is dark again', 'app.state', [], /"realTheme":"dark"/);

    // 18-19: reading the app
    await expect.result('i18n.lc', ['theme.dark'], darkTitle);
    await expect.result('settings.get', ['design_style', 'string'], otherStyle);

    // 20: leave the app where the flow found it, on the weather page: the units page and the settings page are still open
    await step('back to the settings', 'app.back');
    await step('wait for the page', 'app.settle');
    await step('back to the weather', 'app.back');
    await step('wait for the page', 'app.settle');
    await expect.text('menu_button');
};
