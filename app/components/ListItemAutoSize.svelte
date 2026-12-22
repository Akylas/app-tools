<script module lang="ts">
    import { Align, Canvas, CanvasView, Paint } from '@nativescript-community/ui-canvas';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import type { Snippet } from 'svelte';
    import { colors, fontScale, fonts } from '~/variables';
    import type { IListItem } from './ListItem';
    const linePaint = new Paint();
    linePaint.strokeWidth = 1;
    const chevronPaint = new Paint();
    chevronPaint.setTextAlign(Align.RIGHT);
    chevronPaint.textSize = 20;
</script>

<script lang="ts">
    interface Props {
        showBottomLine?: boolean;
        item: IListItem;
        fontSize?: number;
        fontWeight?: any;
        subtitleFontSize?: number;
        columns?: string;
        mainCol?: number;
        extraPaddingLeft?: number;
        /** Top and bottom padding of the text; `null` keeps the default one. */
        verticalPadding?: number;
        /** Where the bottom line starts. */
        lineInset?: number;
        /** A trailing glyph, e.g. a chevron on a row that opens a page. */
        chevron?: string;
        /** Multiplies the title font size into its line height; `null` leaves the line height alone. */
        lineHeightFactor?: number;
        onLinkTap?: (event) => void;
        onLongPress?: (...args) => void;
        /** Calls `onLongPress(item, event)` and ignores `item.onLongPress`, instead of `(item.onLongPress || onLongPress)(event)`. */
        longPressWithItem?: boolean;
        onDraw?: (item: IListItem, event: { canvas: Canvas; object: CanvasView }) => void;
        /** Drawn before the labels, so it is under them. */
        leading?: Snippet;
        children?: Snippet;
        [key: string]: any;
    }
    const {
        chevron = null,
        children,
        columns = '*,auto',
        extraPaddingLeft = 0,
        fontSize = 21,
        fontWeight = 'normal',
        item,
        leading,
        lineHeightFactor = 1.3,
        lineInset = 20,
        longPressWithItem = false,
        mainCol = 0,
        onDraw = null,
        onLinkTap = null,
        onLongPress = null,
        showBottomLine = false,
        subtitleFontSize = 15,
        verticalPadding = null,
        ...rest
    }: Props = $props();

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimary } = $derived($colors);

    $effect.pre(() => {
        linePaint.color = colorOutlineVariant;
    });

    const color = $derived(typeof item.color === 'function' ? item.color(item) : item.color);

    function draw(event: { canvas: Canvas; object: CanvasView }) {
        const canvas = event.canvas;
        const height = canvas.getHeight();
        const width = canvas.getWidth();

        if (item.showBottomLine || showBottomLine) {
            event.canvas.drawLine(lineInset, height - 1, width, height - 1, linePaint);
        }
        if (chevron) {
            chevronPaint.fontFamily = $fonts.mdi;
            chevronPaint.color = colorOnSurfaceVariant;
            const { ascent, descent } = chevronPaint.getFontMetrics();
            canvas.drawText(chevron, width - 16, height / 2 - (ascent + descent) / 2, chevronPaint);
        }
        (item.onDraw || onDraw)?.(item, event);
    }

    const addedPadding = $derived(verticalPadding ?? (item.subtitle?.length > 0 ? 6 : 10) + (__ANDROID__ ? 8 : 12));
</script>

<canvasview
    accessibilityHidden={true}
    {columns}
    padding="0 16 0 16"
    rippleColor={color || colorPrimary}
    ondraw={draw}
    use:conditionalEvent={{
        condition: longPressWithItem ? !!onLongPress : !!(item.onLongPress || onLongPress),
        event: 'longPress',
        callback: longPressWithItem ? (event) => onLongPress(item, event) : item.onLongPress || onLongPress
    }}
    {...rest}>
    <!-- <label
        fontFamily={leftIconFonFamily}
        fontSize={iconFontSize}
        marginLeft="-10"
        text={leftIcon}
        verticalAlignment="middle"
        visibility={!!leftIcon ? 'visible' : 'collapse'}
        width={iconFontSize * 2} /> -->
    <!-- before the labels, so it draws under them -->
    {@render leading?.()}
    <label
        col={mainCol}
        color={item.titleColor || color || colorOnSurface}
        disableCss={true}
        {fontWeight}
        html={item.html}
        paddingBottom={addedPadding}
        paddingRight={chevron ? 24 : 0}
        paddingTop={addedPadding}
        {...extraPaddingLeft ? { paddingLeft: extraPaddingLeft } : {}}
        text={item.text}
        textWrap={true}
        verticalTextAlignment="center"
        {...item.titleProps || rest.titleProps}
        use:conditionalEvent={{ condition: !!(item.onLinkTap || onLinkTap), event: 'linkTap', callback: item.onLinkTap || onLinkTap }}>
        <cspan fontSize={fontSize * $fontScale} {...lineHeightFactor ? { lineHeight: fontSize * $fontScale * lineHeightFactor } : {}} text={item.title || item.name} />
        <cspan color={item.subtitleColor || colorOnSurfaceVariant} fontSize={(item.subtitleFontSize || subtitleFontSize) * $fontScale} text={item.subtitle ? '\n' + item.subtitle : null} />
    </label>

    <label
        col={mainCol + 1}
        color={item.subtitleColor}
        disableCss={true}
        fontSize={(item.rightValueFontSize || subtitleFontSize) * $fontScale}
        marginLeft={16}
        marginRight={chevron ? 22 : 0}
        {...extraPaddingLeft ? { paddingLeft: extraPaddingLeft } : {}}
        text={typeof item.rightValue === 'function' ? item.rightValue() : item.rightValue}
        textAlignment="right"
        verticalAlignment="middle"
        visibility={!!item.rightValue ? 'visible' : 'collapse'} />
    {@render children?.()}
</canvasview>
