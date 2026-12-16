<script module lang="ts">
    import SettingsSlider from './SettingsSlider.svelte';
    import PopoverBackgroundView from '@shared/components/PopoverBackgroundView.svelte';
</script>

<script lang="ts">
    interface Props {
        icon?: string;
        title?: string;
        min?: number;
        max?: number;
        step?: number;
        value?: number;
        defaultValue?: number;
        onChange?: (value: number) => void;
        formatter?: (value: number) => string;
        valueFormatter?: (value: number) => string;
        [key: string]: any;
    }
    const {
        defaultValue = 0,
        formatter = (value) => value + '',
        icon = null,
        max = 1,
        min = 0,
        onChange = null,
        step = 0.01,
        title = null,
        value,
        valueFormatter = (value) => value.toFixed(1),
        ...rest
    }: Props = $props();
</script>

<PopoverBackgroundView rows="auto" {...rest}>
    <SettingsSlider {defaultValue} {formatter} {icon} {max} {min} {onChange} {step} {title} {value} {valueFormatter} />
</PopoverBackgroundView>
