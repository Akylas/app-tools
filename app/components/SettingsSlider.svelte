<svelte:options accessors />

<script context="module" lang="ts">
    import { Paint } from '@nativescript-community/ui-canvas';
    import { showError } from '@shared/utils/showError';
    import { colors, fontScale, fonts } from '~/variables';
    import { TextFieldProperties } from '@nativescript-community/ui-textfield';
    import { prompt } from '@nativescript-community/ui-dialogs';
    import { l } from '~/helpers/locale';
    import { Utils } from '@nativescript/core';
    import IconButton from '@shared/components/IconButton.svelte';
</script>

<script lang="ts">
    $: ({ colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSecondary } = $colors);

    export let icon: string = null;
    export let title: string = null;
    export let subtitle: string = null;
    export let fontSize = 16;
    export let subtitleFontSize = 14;
    export let valueFontSize = 14;
    export let min = 0;
    export let max = 1;
    export let step = null;
    export let value;
    export let defaultValue = 0;
    export let onChange = null;
    export let showResetButton = true;
    export let formatter = (value) => value + '';
    export let valueFormatter = (value) => value.toFixed(1);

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

    // let canvas: NativeViewElementNode<CanvasView>;
    let actualValue;
    $: actualValue = snapToStep(value ?? defaultValue);
    function onValueChange(event) {
        value = event.value;
        onChange?.(event.value);
        // canvas?.nativeView.invalidate();
    }
    async function promptForValue(event) {
        try {
            const result = await prompt({
                title,
                message: subtitle,
                okButtonText: l('save'),
                cancelButtonText: l('cancel'),
                autoFocus: true,
                textFieldProperties: {
                    keyboardType: 'number',
                    autocapitalizationType: 'none',
                    autocorrect: false
                } as TextFieldProperties,
                defaultText: actualValue + ''
            });
            Utils.dismissSoftInput();
            const typedValue = result?.result ? parseInt(result.text, 10) : NaN;
            if (isFinite(typedValue)) {
                value = snapToStep(typedValue);
                onChange?.(value);
            }
        } catch (error) {
            showError(error);
        }
    }
    // function onDraw({ canvas, object }: { canvas: Canvas; object: CanvasView }) {
    //     try {
    //         const w = canvas.getWidth();
    //         const h = canvas.getHeight();
    //         let leftPadding = 10;
    //         const topPadding = 30;
    //         if (icon) {
    //             if (!iconPaint) {
    //                 iconPaint = new Paint();
    //                 iconPaint.textSize = 24;
    //                 iconPaint.fontFamily = $fonts.mdi;
    //             }
    //             iconPaint.color = colorOnSurface;
    //             canvas.drawText(icon, leftPadding, topPadding + 5, iconPaint);
    //             leftPadding += 40;
    //         }
    //         if (!textPaint) {
    //             textPaint = new Paint();
    //             textPaint.textSize = 15;
    //         }
    //         textPaint.color = colorOnSurface;
    //         textPaint.setTextAlign(Align.LEFT);

    //         if (title) {
    //             const staticLayout = new StaticLayout(title, textPaint, canvas.getWidth(), LayoutAlignment.ALIGN_NORMAL, 1, 0, true);
    //             canvas.save();
    //             canvas.translate(leftPadding, topPadding);
    //             staticLayout.draw(canvas);
    //             canvas.restore();
    //             // canvas.drawText(title, leftPadding, topPadding, textPaint);
    //         }
    //         canvas.drawText(formatter(min), 10, h - 20, textPaint);
    //         textPaint.setTextAlign(Align.RIGHT);
    //         canvas.drawText(valueFormatter(value), w - 10, topPadding, textPaint);
    //         canvas.drawText(formatter(max), w - 10, h - 20, textPaint);
    //     } catch (err) {
    //         console.error(err, err.stack);
    //     }
    // }
</script>

<gridlayout {...$$restProps} columns="auto,*,auto" height="auto" padding="10 10 10 10" rows="auto,auto, auto">
    <!-- <canvasview bind:this={canvas} on:draw={onDraw} /> -->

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
    <label col={2} color={colorOnSurface} fontSize={valueFontSize * $fontScale} text={valueFormatter(actualValue)} textAlignment="right" verticalTextAlignment="center" on:tap={promptForValue} />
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
            on:valueChange={onValueChange} />
        <IconButton col={3} color={colorPrimary} isVisible={showResetButton} marginLeft={10} small={true} text="mdi-restore" verticalTextAlignment="center" on:tap={(e) => (value = defaultValue)} />
    </gridLayout>
</gridlayout>
