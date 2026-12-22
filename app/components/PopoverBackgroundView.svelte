<script module lang="ts">
    import type { Snippet } from 'svelte';
    import { colors } from '~/variables';

    // iOS: the native popover draws the background, radius and shadow, so none of them may be drawn again
    const NATIVE_CHROME_PROPS = ['backgroundColor', 'borderColor', 'borderRadius', 'borderWidth', 'elevation', 'margin'];
    function withoutNativeChrome(props: Record<string, any>) {
        return Object.fromEntries(Object.entries(props).filter(([key]) => !NATIVE_CHROME_PROPS.includes(key)));
    }
</script>

<script lang="ts">
    interface Props {
        flat?: boolean;
        backgroundColor?: string;
        /** With `flat`, receives the props of the container to apply to its own root. */
        children?: Snippet<[{ props: Record<string, any> }]>;
        [key: string]: any;
    }
    const { backgroundColor: backgroundColorProp = null, children, flat = false, ...rest }: Props = $props();

    // technique for only specific properties to get updated on store change
    const { colorSurfaceContainer } = $derived($colors);
    const backgroundColor = $derived(backgroundColorProp ?? colorSurfaceContainer);
    const containerProps = $derived(
        __IOS__ ? { padding: '0 10 0 10', ...withoutNativeChrome(rest) } : { backgroundColor, borderRadius: 10, elevation: 4, margin: 4, padding: '0 10 0 10', ...rest }
    );
</script>

<gesturerootview columns="auto" rows="auto">
    {#if flat}
        {@render children?.({ props: containerProps })}
    {:else}
        <gridlayout {...containerProps}>{@render children?.({ props: containerProps })}</gridlayout>
    {/if}
</gesturerootview>
