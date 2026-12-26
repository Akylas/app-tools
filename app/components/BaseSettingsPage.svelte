<!--
    `SettingsPageCore` with the default rows (section header, switch, checkbox, right icon, left icon, default). The
    rows an app gives in `templates` replace the default ones of the same key.
-->
<script module lang="ts">
    import type { Component } from 'svelte';
    import IconButton from '@shared/components/IconButton.svelte';
    import ListItemAutoSize from '@shared/components/ListItemAutoSize.svelte';
    import SettingsPageCore, { type Props as CoreProps, type SettingsPageContext } from '@shared/components/SettingsPageCore.svelte';
    import type { SettingItem } from '@shared/utils/settingsHandlers';
    import { colors, fonts } from '~/variables';

    export { getStoreSetting } from '@shared/utils/settingsHandlers';
    export type { SettingsPageContext };

    export interface Props extends CoreProps {
        /** The component drawing a row: it takes the props of the shared `ListItemAutoSize`, so an app can draw its own. */
        itemComponent?: Component<any>;
        /** The component of a row draws the `icon` of the item itself: the page does not add a label for it. */
        iconInRow?: boolean;
        /** Spread into every row, to restyle them from the app. */
        itemProps?: any;
        /** Props spread last into each row, from the item (a grouped card's corners and margins...). */
        getItemProps?: (item: any) => any;
        /** Props spread into the icon of a `leftIcon` row. */
        getLeftIconProps?: (item: any) => any;
        /** Css class of the section header rows. */
        sectionHeaderClass?: string;
        /** When set, the left icon is styled by this css class alone instead of the inline defaults. */
        leftIconClass?: string;
    }
</script>

<script lang="ts">
    // `showSearch` is bound to the search field of the action bar
    let {
        getItemProps = null,
        getLeftIconProps = null,
        iconInRow = false,
        itemComponent: ItemRow = ListItemAutoSize,
        itemProps = {},
        leftIconClass = null,
        sectionHeaderClass = 'sectionHeader',
        showSearch = $bindable(false),
        templates = {},
        ...rest
    }: Props = $props();

    const { colorOnBackground } = $derived($colors);

    let core: ReturnType<typeof SettingsPageCore> = $state();
    let context: SettingsPageContext = $state.raw();

    export function refresh(...args: Parameters<SettingsPageContext['refresh']>) {
        core.refresh(...args);
    }
    export function refreshVisibleItems() {
        core.refreshVisibleItems();
    }
    export function updateItem(item, key?: string) {
        core.updateItem(item, key);
    }
    export function showSearchBar() {
        core.showSearchBar();
    }
    export function hideSearchBar() {
        core.hideSearchBar();
    }

    const defaultTemplates = {
        template_sectionheader,
        template_switch,
        template_checkbox,
        template_rightIcon,
        template_leftIcon,
        children: defaultRow
    };
</script>

{#snippet template_sectionheader({ item }: { item: SettingItem })}
    <label class={sectionHeaderClass} {...item.additionalProps || {}} text={item.title} />
{/snippet}

{#snippet template_switch({ item }: { item: SettingItem })}
    <ItemRow
        item={{ ...item, title: context.getTitle(item), subtitle: context.getDescription(item) }}
        {...itemProps}
        {...getItemProps?.(item)}
        onlongPress={(event) => context.onLongPress(item, event)}
        ontap={(event) => context.onTap(item, event)}>
        <switch id="checkbox" checked={item.value} col={1} marginLeft={10} verticalAlignment="center" oncheckedChange={(event) => context.onCheckBox(item, event)} />
    </ItemRow>
{/snippet}

{#snippet template_checkbox({ item }: { item: SettingItem })}
    <ItemRow
        item={{ ...item, title: context.getTitle(item), subtitle: context.getDescription(item) }}
        {...itemProps}
        {...getItemProps?.(item)}
        onlongPress={(event) => context.onLongPress(item, event)}
        ontap={(event) => context.onTap(item, event)}>
        <checkbox id="checkbox" checked={item.value} col={1} oncheckedChange={(event) => context.onCheckBox(item, event)} />
    </ItemRow>
{/snippet}

{#snippet template_rightIcon({ item }: { item: SettingItem })}
    <ItemRow
        item={{ ...item, title: context.getTitle(item), subtitle: context.getDescription(item) }}
        {...itemProps}
        showBottomLine={false}
        {...getItemProps?.(item)}
        onlongPress={(event) => context.onLongPress(item, event)}
        ontap={(event) => context.onTap(item, event)}>
        <IconButton col={1} text={item.rightBtnIcon} ontap={(event) => context.onRightIconTap(item, event)} />
    </ItemRow>
{/snippet}

{#snippet template_leftIcon({ item }: { item: SettingItem })}
    <ItemRow
        columns="auto,*,auto"
        item={{ ...item, title: context.getTitle(item), subtitle: context.getDescription(item) }}
        {...itemProps}
        mainCol={1}
        showBottomLine={false}
        {...getItemProps?.(item)}
        onlongPress={(event) => context.onLongPress(item, event)}
        ontap={(event) => context.onTap(item, event)}>
        {#if iconInRow}
            <!-- the row draws it -->
        {:else if leftIconClass}
            <label class={leftIconClass} col={0} text={item.icon} {...getLeftIconProps?.(item)} />
        {:else}
            <label col={0} color={colorOnBackground} fontFamily={$fonts.mdi} fontSize={24} padding="0 10 0 0" text={item.icon} verticalAlignment="center" {...getLeftIconProps?.(item)} />
        {/if}
    </ItemRow>
{/snippet}

{#snippet defaultRow({ item }: { item: SettingItem })}
    <ItemRow
        item={{ ...item, title: context.getTitle(item), subtitle: context.getDescription(item) }}
        {...itemProps}
        showBottomLine={false}
        {...getItemProps?.(item)}
        onlongPress={(event) => context.onLongPress(item, event)}
        ontap={(event) => context.onTap(item, event)} />
{/snippet}

<SettingsPageCore bind:this={core} bind:context bind:showSearch templates={{ ...defaultTemplates, ...templates }} {...rest} />
