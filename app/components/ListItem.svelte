<script module lang="ts">
    import type { Canvas, CanvasView } from '@nativescript-community/ui-canvas';
    import type { Color } from '@nativescript/core';
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import type { Snippet } from 'svelte';
    import { colors, fontScale as fontScaleStore, fonts } from '~/variables';
    import type { IListItem } from './ListItem';
</script>

<script lang="ts">
    interface Props {
        showBottomLine?: boolean;
        extraPaddingLeft?: number;
        iconFontSize?: number;
        fontSize?: number;
        fontWeight?: string | number;
        subtitleFontSize?: number;
        columns?: string;
        mainCol?: number;
        onLongPress?: (item, e) => void;
        /** Calls `onLongPress(item, event)` and ignores `item.onLongPress`, instead of `(item.onLongPress || onLongPress)(event)`. */
        longPressWithItem?: boolean;
        /** Replaces the `fontScale` store, e.g. with a capped scale. */
        fontScaleOverride?: number;
        leftIconFonFamily?: string;
        color?: string | Color;
        subtitleColor?: string | Color;
        item: IListItem;
        onDraw?: (event: { canvas: Canvas; object: CanvasView }) => void;
        children?: Snippet;
        [key: string]: any;
    }
    const {
        children,
        color = null,
        columns = '*',
        extraPaddingLeft = 0,
        fontScaleOverride = null,
        fontSize = 17,
        fontWeight = 500,
        iconFontSize = 24,
        item,
        leftIconFonFamily = null,
        longPressWithItem = false,
        mainCol = 0,
        onDraw = null,
        onLongPress = null,
        showBottomLine = false,
        subtitleColor = null,
        subtitleFontSize = 14,
        ...rest
    }: Props = $props();

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorOnSurfaceVariant, colorOutlineVariant, colorPrimary } = $derived($colors);
    const fontScale = $derived(fontScaleOverride ?? $fontScaleStore);
    const itemColor = $derived(typeof item.color === 'function' ? item.color(item) : item.color);
</script>

<canvasview
    {columns}
    padding="0 16 0 16"
    rippleColor={colorPrimary}
    use:conditionalEvent={{
        condition: longPressWithItem ? !!onLongPress : !!(item.onLongPress || onLongPress),
        event: 'longPress',
        callback: longPressWithItem ? (event) => onLongPress(item, event) : item.onLongPress || onLongPress
    }}
    {...rest}>
    <canvaslabel col={mainCol} color={itemColor || color || colorOnSurface} ondraw={onDraw}>
        <cgroup paddingBottom={item.subtitle ? 10 : 0} verticalAlignment="middle">
            <cspan
                color={item.iconColor}
                fontFamily={item.iconFontFamily || leftIconFonFamily || $fonts.mdi}
                fontSize={(item.iconFontSize || iconFontSize) * fontScale}
                paddingLeft="8"
                text={item.icon}
                visibility={item.icon ? 'visible' : 'hidden'}
                width={iconFontSize * 2} />
        </cgroup>
        <cgroup paddingLeft={(item.icon ? 38 * fontScale : 0) + extraPaddingLeft} textAlignment="left" verticalAlignment="middle">
            <cspan fontSize={(item.fontSize || fontSize) * fontScale} {fontWeight} text={item.title || item.name} />
            <cspan
                color={item.subtitleColor || subtitleColor || colorOnSurfaceVariant}
                fontSize={(item.subtitleFontSize || subtitleFontSize) * fontScale}
                text={item.subtitle ? '\n' + item.subtitle : ''}
                visibility={item.subtitle ? 'visible' : 'hidden'} />
        </cgroup>
    </canvaslabel>
    {@render children?.()}
    {#if showBottomLine}
        <line color={colorOutlineVariant} height="1" startX="20" startY="0" stopX="100%" stopY="0" strokeWidth="1" verticalAlignment="bottom" />
    {/if}
</canvasview>
