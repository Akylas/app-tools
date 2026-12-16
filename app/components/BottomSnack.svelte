<script module lang="ts">
    import { conditionalEvent } from '@shared/utils/svelte/ui';
    import { colors, windowInset } from '~/variables';
</script>

<script lang="ts">
    interface Props {
        longPress?: (event) => void;
        text?: string;
        progress?: number;
        translateY?: number;
        [key: string]: any;
    }
    const { longPress = null, progress = null, text = null, translateY = 100, ...rest }: Props = $props();

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorSurfaceContainer } = $derived($colors);
</script>

<gridlayout
    backgroundColor={colorSurfaceContainer}
    borderRadius={4}
    columns="*"
    elevation={4}
    margin={`0 24 ${$windowInset.bottom + 5} 24`}
    rows="46,4"
    {translateY}
    verticalAlignment="bottom"
    {...rest}
    use:conditionalEvent={{ condition: !!longPress, event: 'longPress', callback: longPress }}>
    <label color={colorOnSurface} fontSize={14} fontWeight="500" maxLines={2} padding="10 12 10 12" rowSpan={2} {text} verticalTextAlignment="center" />
    <progress backgroundColor="transparent" busy={progress === -1} indeterminate={progress === -1} row={1} value={progress} visibility={progress !== null ? 'visible' : 'collapse'} />
</gridlayout>
