<script module lang="ts">
    import { showError } from '@shared/utils/showError';
    import { colors, fontScale, fonts } from '~/variables';
    import type { TextFieldProperties } from '@nativescript-community/ui-textfield';
    import { prompt } from '@nativescript-community/ui-dialogs';
    import { l } from '~/helpers/locale';
    import { Utils } from '@nativescript/core';
    import IconButton from '@shared/components/IconButton.svelte';
</script>

<script lang="ts">
    interface Props {
        icon?: string;
        title?: string;
        subtitle?: string;
        fontSize?: number;
        subtitleFontSize?: number;
        valueFontSize?: number;
        min?: number;
        max?: number;
        step?: number;
        value?: number;
        defaultValue?: number;
        onChange?: (value: number) => void;
        showResetButton?: boolean;
        formatter?: (value: number) => string;
        valueFormatter?: (value: number) => string;
        [key: string]: any;
    }
    const {
        defaultValue = 0,
        fontSize = 16,
        formatter = (value) => value + '',
        icon = null,
        max = 1,
        min = 0,
        onChange = null,
        showResetButton = true,
        step = null,
        subtitle = null,
        subtitleFontSize = 14,
        title = null,
        value,
        valueFontSize = 14,
        valueFormatter = (value) => value.toFixed(1),
        ...rest
    }: Props = $props();

    const { colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSecondary } = $derived($colors);

    /**
     * Material's slider throws outright — not a warning, an IllegalStateException while drawing — when
     * the value is not `min` plus a whole number of steps. A stored setting has no reason to be one:
     * the step, the min or the unit can change under a value that was saved long before, and the value
     * prompt below takes any number the user types. Snapping on the way in mirrors what the callers'
     * `onChange` already does on the way out. A value that is not a finite number (a `NaN` from the
     * prompt) falls back to the default, and any other is kept inside `min`..`max`.
     */
    function snapToStep(rawValue: number) {
        if (typeof rawValue !== 'number' || !isFinite(rawValue)) {
            return defaultValue;
        }
        const clamped = Math.min(max, Math.max(min, rawValue));
        if (!(step > 0)) {
            return clamped;
        }
        return Math.min(max, Math.max(min, min + Math.round((clamped - min) / step) * step));
    }

    // what the user set, until the parent hands a new `value`
    let userValue: number = $state(null);
    $effect.pre(() => {
        void value;
        userValue = null;
    });
    const actualValue = $derived(snapToStep(userValue ?? value ?? defaultValue));
    function onValueChange(event) {
        userValue = event.value;
        onChange?.(event.value);
    }

    const textFieldProperties: TextFieldProperties = {
        keyboardType: 'number',
        autocapitalizationType: 'none',
        autocorrect: false
    };
    async function promptForValue() {
        try {
            const result = await prompt({
                title,
                message: subtitle,
                okButtonText: l('save'),
                cancelButtonText: l('cancel'),
                autoFocus: true,
                textFieldProperties,
                defaultText: actualValue + ''
            });
            Utils.dismissSoftInput();
            const typedValue = result?.result ? parseInt(result.text, 10) : NaN;
            if (isFinite(typedValue)) {
                userValue = snapToStep(typedValue);
                onChange?.(userValue);
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout {...rest} columns="auto,*,auto" height="auto" padding="10 10 10 10" rows="auto,auto, auto">
    <label color={colorOnSurface} fontFamily={$fonts.mdi} fontSize={24 * $fontScale} marginRight={8} text={icon} verticalTextAlignment="center" visibility={icon ? 'visible' : 'collapse'} />
    <label col={1} color={colorOnSurface} fontSize={fontSize * $fontScale} padding="0 10 0 0" text={title} textWrap={true} verticalTextAlignment="center" />
    <label
        col={1}
        color={colorOnSurfaceVariant}
        fontSize={subtitleFontSize * $fontScale}
        row={1}
        text={subtitle}
        verticalTextAlignment="center"
        visibility={subtitle && subtitle.length > 0 ? 'visible' : 'collapse'} />
    <label col={2} color={colorOnSurface} fontSize={valueFontSize * $fontScale} text={valueFormatter(actualValue)} textAlignment="right" verticalTextAlignment="center" ontap={promptForValue} />
    <gridLayout colSpan={3} columns="auto,*,auto,auto" row={2}>
        <label col={2} color={colorOnSurface} fontSize={valueFontSize * $fontScale} text={formatter(max)} textAlignment="right" verticalTextAlignment="center" />
        <label color={colorOnSurface} fontSize={valueFontSize * $fontScale} text={formatter(min)} verticalTextAlignment="center" />
        <slider
            col={1}
            color={actualValue === defaultValue ? colorSecondary : colorPrimary}
            maxValue={max}
            minValue={min}
            stepSize={step}
            value={actualValue}
            verticalAlignment="bottom"
            onvalueChange={onValueChange} />
        <IconButton col={3} color={colorPrimary} isVisible={showResetButton} marginLeft={10} small={true} text="mdi-restore" verticalTextAlignment="center" ontap={() => (userValue = defaultValue)} />
    </gridLayout>
</gridlayout>
