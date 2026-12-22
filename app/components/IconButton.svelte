<script module lang="ts">
    import { Canvas, CanvasView, LayoutAlignment, Paint, StaticLayout } from '@nativescript-community/ui-canvas';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import { actionBarButtonHeight, colors, fonts } from '~/variables';
    import { showToolTip } from '@shared/utils/ui';

    const iconPaints: { [k: string]: Paint } = {};
    // sizes can be strings like '*' or '50%', which must go through untouched
    const scaled = (value, scale: number) => (scale === 1 ? value : value * scale);
    const subtitlePaint = new Paint();
</script>

<script lang="ts">
    interface Props {
        isVisible?: boolean;
        isHidden?: boolean;
        white?: boolean;
        isEnabled?: boolean;
        small?: boolean;
        gray?: boolean;
        isSelected?: boolean;
        text?: string;
        subtitle?: string;
        fontFamily?: string;
        selectedColor?: string;
        color?: string;
        /** The colour of a `gray` or disabled button; the `colorOnSurfaceVariant` theme colour by default. */
        grayColor?: string;
        /** The colour of a disabled button's glyph. */
        disabledColor?: string;
        selectedBackgroundColor?: string;
        /** The corner radius of a button that is not `rounded`; 10 on Android and the native one on iOS by default. */
        borderRadius?: number;
        /** Multiplies the font size, width and height of the iOS button, which the system scales with the text size. */
        sizeScale?: number;
        onLongPress?: (event) => void;
        fontSize?: number;
        subtitleFontSize?: number;
        size?: number | string;
        tooltip?: string;
        rounded?: boolean;
        shape?: string;
        height?: number | string;
        width?: number | string;
        [key: string]: any;
    }
    const {
        borderRadius = null,
        color = null,
        disabledColor = 'lightgray',
        fontFamily = null,
        fontSize = 0,
        gray = false,
        grayColor = null,
        height = null,
        isEnabled = true,
        isHidden = false,
        isSelected = false,
        isVisible = true,
        onLongPress = null,
        rounded = true,
        selectedBackgroundColor = null,
        selectedColor = null,
        shape = null,
        size = null,
        sizeScale = 1,
        small = false,
        subtitle = null,
        subtitleFontSize = null,
        text = null,
        tooltip = null,
        white = false,
        width = null,
        ...rest
    }: Props = $props();

    const { colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $derived($colors);

    let canvas: NativeViewElementNode<CanvasView>;

    const actualSize = $derived(size ?? (subtitle ? (small ? 40 : $actionBarButtonHeight + 20) : small ? 30 : $actionBarButtonHeight));
    const actualSelectedColor = $derived(selectedColor ?? (white ? 'white' : undefined));
    const actualGrayColor = $derived(grayColor || colorOnSurfaceVariant);
    const actualColor = $derived(!isEnabled ? actualGrayColor : color || (white ? 'white' : gray ? actualGrayColor : colorOnSurface));
    const actualLongPress = $derived(
        onLongPress || tooltip
            ? (event) => {
                  if (onLongPress) {
                      onLongPress(event);
                  } else {
                      showToolTip(tooltip);
                  }
              }
            : null
    );
    $effect(() => {
        void text;
        void actualColor;
        void isSelected;
        canvas?.nativeView?.redraw();
    });

    function onCanvasDraw({ canvas, object }: { canvas: Canvas; object: CanvasView }) {
        if (!text && !subtitle) {
            return;
        }
        const theFontFamily = fontFamily || $fonts.mdi;
        let iconPaint = iconPaints[theFontFamily];
        if (!iconPaint) {
            iconPaint = iconPaints[theFontFamily] = new Paint();
            iconPaint.fontFamily = theFontFamily;
        }
        iconPaint.textSize = fontSize ? fontSize : small ? 16 : 24;
        iconPaint.color = isEnabled ? (isSelected ? actualSelectedColor || colorPrimary : actualColor) : disabledColor;
        const width = canvas.getWidth();
        const halfHeight = canvas.getHeight() / 2;
        let staticLayout = new StaticLayout(text, iconPaint, width, LayoutAlignment.ALIGN_CENTER, 1, 0, true);
        if (subtitle) {
            const iconHeight = staticLayout.getHeight();
            canvas.translate(0, halfHeight - iconHeight);
            staticLayout.draw(canvas);

            subtitlePaint.color = isEnabled ? actualColor : disabledColor;
            subtitlePaint.textSize = subtitleFontSize || (small ? 10 : 12);
            staticLayout = new StaticLayout(subtitle, subtitlePaint, width, LayoutAlignment.ALIGN_CENTER, 1, 0, true);
            canvas.translate(0, iconHeight);
            // canvas.drawText(subtitle, width / 2, halfHeight, subtitlePaint);
            staticLayout.draw(canvas);
        } else {
            canvas.translate(0, halfHeight - staticLayout.getHeight() / 2);
            staticLayout.draw(canvas);
        }
    }
</script>

{#if __ANDROID__}
    <canvasview
        bind:this={canvas}
        accessibilityLabel={tooltip}
        {...selectedBackgroundColor ? { backgroundColor: selectedBackgroundColor } : {}}
        borderRadius={shape === 'round' || (rounded && !shape) ? Number(height || actualSize) / 2 : (borderRadius ?? 10)}
        disableCss={true}
        height={height || actualSize}
        isUserInteractionEnabled={isEnabled}
        rippleColor={actualColor}
        visibility={isVisible ? 'visible' : isHidden ? 'hidden' : 'collapse'}
        width={width || actualSize}
        {...rest}
        ondraw={onCanvasDraw}
        use:conditionalEvent={{ condition: !!actualLongPress, event: 'longPress', callback: actualLongPress }} />
{:else}
    <mdbutton
        color={isSelected ? actualSelectedColor : actualColor}
        disableCss={true}
        fontFamily={fontFamily || $fonts.mdi}
        {isEnabled}
        isUserInteractionEnabled={isEnabled}
        padding={0}
        rippleColor={actualColor}
        shape={shape || (rounded ? 'round' : null)}
        {text}
        variant="text"
        {...selectedBackgroundColor ? { backgroundColor: selectedBackgroundColor } : {}}
        {...borderRadius && !(shape || rounded) ? { borderRadius } : {}}
        visibility={isVisible ? 'visible' : isHidden ? 'hidden' : 'collapse'}
        {...rest}
        accessibilityLabel={tooltip}
        fontSize={scaled(fontSize ? fontSize : small ? 16 : 24, sizeScale)}
        height={scaled(height || actualSize, sizeScale)}
        width={scaled(width || actualSize, sizeScale)}
        onlongPress={actualLongPress}
        use:conditionalEvent={{ condition: !!actualLongPress, event: 'longPress', callback: actualLongPress }} />
{/if}
