<script module lang="ts">
    import PopoverBackgroundView from '@shared/components/PopoverBackgroundView.svelte';
    import IconButton from '@shared/components/IconButton.svelte';
    import { untrack } from 'svelte';
    import { colors } from '~/variables';

    interface SliderItem {
        icon?: string;
        title?: string;
        min: number;
        max: number;
        step: number;
        value?: number;
        resetValue?: number;
        onChange: (value: number) => void;
        formatter?: (value: number) => string;
    }

    /**
     * Material's slider throws outright — not a warning, an IllegalStateException while drawing — when
     * the value is not `min` plus a whole number of steps. A stored setting has no reason to be one:
     * the step, the min or the unit can change under a value that was saved long before. Snapping on
     * the way in mirrors what the callers' `onChange` already does on the way out.
     */
    function snapToStep(item: SliderItem, rawValue: number) {
        const min = item.min ?? 0;
        if (!(item.step > 0) || typeof rawValue !== 'number' || !isFinite(rawValue)) {
            return rawValue;
        }
        return Math.min(item.max, Math.max(min, min + Math.round((rawValue - min) / item.step) * item.step));
    }
</script>

<script lang="ts">
    interface Props {
        items?: SliderItem[];
        [key: string]: any;
    }
    const { items: itemsProp = [], ...rest }: Props = $props();

    const { colorPrimary } = $derived($colors);
    // once, as the popover opens: the label reads `item.value` and the slider is handed the same one,
    // so snapping only the binding would show a number the slider is not sitting on
    const items = $state(
        untrack(() => itemsProp).map((item) => ({ ...item, value: snapToStep(item, item.value), resetValue: snapToStep(item, item.resetValue) }))
    );

    function onValueChange(item: SliderItem, event) {
        item.value = event.value; // needed for resetValue to update the slider
        item.onChange?.(event.value);
    }
    function resetValue(item: SliderItem) {
        item.value = item.resetValue;
        item.onChange?.(item.resetValue);
    }
</script>

<PopoverBackgroundView rows={Array(items.length).fill('auto').join(',')} {...rest}>
    {#each items as item, index (item.title)}
        <gridlayout columns="auto,*,auto,auto" row={index} rows="auto,auto">
            {#if item.icon}
                <label class="icon-label" marginTop={0} text={item.icon} />
            {/if}
            {#if item.title}
                <label col={1} marginTop={4} text={item.title} verticalTextAlignment="center" />
            {/if}
            <!-- <label row={1} text={(item.formatter?.(item.min) || item.min) + ''} textAlignment="center" verticalTextAlignment="center" /> -->
            <label col={2} row={1} text={(item.formatter?.(item.value) || item.value) + ''} textAlignment="center" verticalTextAlignment="center" />
            <slider colSpan={2} maxValue={item.max} minValue={item.min} row={1} stepSize={item.step} value={item.value} onvalueChange={(event) => onValueChange(item, event)} />

            {#if item.resetValue !== undefined}
                <IconButton col={3} color={colorPrimary} marginLeft={10} row={1} small={true} text="mdi-restore" verticalTextAlignment="center" ontap={() => resetValue(item)} />
            {/if}
        </gridlayout>
    {/each}
</PopoverBackgroundView>
