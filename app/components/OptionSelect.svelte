<script module lang="ts">
    import type { Canvas, CanvasView } from '@nativescript-community/ui-canvas';
    import type { CheckBox } from '@nativescript-community/ui-checkbox';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import { openFilePicker } from '@nativescript-community/ui-document-picker';
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { TextField } from '@nativescript-community/ui-textfield';
    import { type Color, type EventData, File, ObservableArray, Utils, View } from '@nativescript/core';
    import { debounce } from '@nativescript/core/utils';
    import IconButton from '@shared/components/IconButton.svelte';
    import ListItem from '@shared/components/ListItem.svelte';
    import ListItemAutoSize from '@shared/components/ListItemAutoSize.svelte';
    import TogglePill from '@shared/components/TogglePill.svelte';
    import type { IListItem } from '@shared/components/ListItem';
    import { type Component, type Snippet, onDestroy, untrack } from 'svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { lc } from '~/helpers/locale';
    import { colors, fontScale, fonts } from '~/variables';

    export type { IListItem };
    export interface OptionToggle {
        id: string;
        icon?: string;
        label: string;
        selected: boolean;
    }
    export interface OptionType extends IListItem {
        group?: string;
        isPick?: boolean;
        boxType?: string;
        type?: string;
        [k: string]: any;
    }
</script>

<script lang="ts">
    interface Props {
        title?: string;
        /** Toggle pills above the list; a tap flips `selected` then calls `onToggle`. Wraps to 2 columns past 2 toggles. */
        toggles?: OptionToggle[];
        onToggle?: (toggle: OptionToggle) => void;
        /** The component drawing a toggle: receives `icon`, `label`, `selected`, grid placement, and fires `tap`. */
        togglePill?: Component<any>;
        showFilter?: boolean;
        showBorders?: boolean;
        backgroundColor?: string | Color;
        borderRadius?: number;
        rowHeight?: number;
        /** Heights of the `separator` item (a hairline between two groups), of the `tiles` item (a wrapping grid) and of the `footer` item (one row of small buttons). */
        separatorHeight?: number;
        tilesHeight?: number;
        footerHeight?: number;
        /** A `tiles` icon on a rounded square of this colour (and size, radius); none keeps the bare icon. */
        tileIconBackground?: string;
        tileIconColor?: string;
        tileIconSize?: number;
        tileIconRadius?: number;
        /** Colour of the hairlines of the `separator`, `footer` and toggles; defaults to `colorOutlineVariant`. */
        hairlineColor?: string;
        autofocus?: boolean;
        estimatedItemSize?: boolean;
        autoSize?: boolean;
        isScrollEnabled?: boolean;
        width?: string | number;
        containerColumns?: string;
        autoSizeListItem?: boolean;
        fontWeight?: string | number;
        options: OptionType[] | ObservableArray<OptionType>;
        onClose?: (value?: OptionType) => void;
        selectedIndex?: number;
        height?: number | string;
        fontSize?: number;
        iconFontSize?: number;
        onlyOneSelected?: boolean;
        onCheckBox?: (item, value, e) => void;
        onRightIconTap?: (item, e) => void;
        onLongPress?: (item, e) => void;
        /** For a row `component` that already calls `onLongPress(item, event)` itself: hands `onLongPress` through untouched. */
        rowLongPressWithItem?: boolean;
        autoReloadItemOnLayout?: boolean;
        /** Extra attributes of the `checkbox` / `switch` views, applied last. */
        checkboxProps?: Partial<svelteNative.JSX.ViewAttributes> & { [k: string]: any };
        switchProps?: Partial<svelteNative.JSX.ViewAttributes> & { [k: string]: any };
        /** Extra attributes for the row `component` of one item, by template type (`checkbox`, `switch`, ...). */
        getRowProps?: (item: OptionType, templateType: string) => Record<string, any>;
        titleProps?: Partial<svelteNative.JSX.LabelAttributes>;
        titleHolderProps?: Partial<svelteNative.JSX.StackLayoutAttributes>;
        subtitleProps?: Partial<svelteNative.JSX.LabelAttributes>;
        templateProps?: Partial<svelteNative.JSX.GridLayoutAttributes> & {
            [k: string]: Partial<svelteNative.JSX.ViewAttributes>;
        };
        component?: Component<any>;
        /** Replaces the title label. */
        header?: Snippet<[{ title: string }]>;
        /** Replaces the filter field. */
        filter?: Snippet<[{ autofocus: boolean; clearFilter: () => void; filter: string; onLoaded: (event: EventData) => void; onReturnPress: () => void; setFilter: (value: string) => void }]>;
        /** Replaces the icon of a `lefticon` row. */
        lefticon?: Snippet<[{ item: OptionType }]>;
        /** Replaces the image of an `image` row. */
        image?: Snippet<[{ item: OptionType }]>;
        /** More templates of the list, as `template_<key>` snippets. They can call `onTap`, `onCheckedChanged` and `close` of the instance (`bind:this`). */
        templates?: Record<string, Snippet<[{ item: OptionType; index: number }]>>;
        /** Picks the template of an item: gets the one the list would use and returns the one to use. */
        itemTemplateSelector?: (item: OptionType, defaultTemplate: string) => string;
        /** Attributes of the root view, around the title, the filter and the list. */
        rootProps?: Partial<svelteNative.JSX.GestureRootViewAttributes> & { [k: string]: any };
        /** Attributes of the default filter field holder, applied last. */
        filterProps?: Partial<svelteNative.JSX.GridLayoutAttributes> & { [k: string]: any };
        [key: string]: any;
    }
    // `toggles` is a state: a tap flips `selected` on the caller's own objects through it
    const {
        autofocus = false,
        autoReloadItemOnLayout = false,
        autoSize = false,
        autoSizeListItem = false,
        backgroundColor = null,
        borderRadius = 8,
        checkboxProps = {},
        component: componentProp = null,
        containerColumns = '*',
        estimatedItemSize = true,
        filter: filterSnippet,
        filterProps = {},
        fontSize = 16,
        fontWeight = 'bold',
        footerHeight = 44,
        getRowProps = null,
        hairlineColor = null,
        header,
        height = null,
        iconFontSize = 24,
        image,
        isScrollEnabled = true,
        itemTemplateSelector: itemTemplateSelectorProp = null,
        lefticon,
        onCheckBox = null,
        onClose = null,
        onLongPress = null,
        onlyOneSelected = false,
        onRightIconTap = null,
        onToggle = null,
        options,
        rowHeight = null,
        rootProps = {},
        rowLongPressWithItem = false,
        selectedIndex = -1,
        separatorHeight = 12,
        showBorders = false,
        showFilter = false,
        subtitleProps = {},
        switchProps = {},
        templateProps = {},
        templates = {},
        tileIconBackground = null,
        tileIconColor = null,
        tileIconRadius = 12,
        tileIconSize = 40,
        tilesHeight = 128,
        title = null,
        titleHolderProps = {},
        titleProps = {},
        togglePill: TogglePillComponent = TogglePill,
        toggles = null,
        width = '*',
        ...rest
    }: Props = $props();

    const Row = $derived(componentProp ?? (autoSizeListItem ? ListItemAutoSize : ListItem));
    const toggleList = $state(untrack(() => toggles));
    let collectionView: NativeViewElementNode<CollectionView> = $state();
    let currentlyCheckedItem: OptionType = null;
    let filter: string = $state(null);
    let appliedFilter: string = $state(null);
    const filteredOptions = $derived.by(() => {
        if (!appliedFilter) {
            return options;
        }
        const lowerFilter = appliedFilter.toLowerCase();
        return options.filter((option) => (option.name || option.title || '').toLowerCase().includes(lowerFilter));
    });

    // technique for only specific properties to get updated on store change
    const { colorOnSurface, colorOnSurfaceVariant, colorOutline, colorOutlineVariant, colorPrimary } = $derived($colors);
    const hairline = $derived(hairlineColor || colorOutlineVariant);

    const updateFilteredDebounce = debounce((value: string) => (appliedFilter = value), 500);
    $effect(() => {
        updateFilteredDebounce(filter);
    });

    function getRowLongPress(item: OptionType): (...args) => void {
        if (!onLongPress) {
            return null;
        }
        return rowLongPressWithItem ? onLongPress : (event) => onLongPress(item, event);
    }

    export function close(value?: OptionType) {
        (onClose || closeBottomSheet)(value);
    }

    let checkboxTapTimer;
    function clearCheckboxTimer() {
        if (checkboxTapTimer) {
            clearTimeout(checkboxTapTimer);
            checkboxTapTimer = null;
        }
    }
    async function onRightTap(item: OptionType, event) {
        onRightIconTap?.(item, event);
    }
    export async function onTap(item: OptionType, event) {
        if (item.isPick) {
            try {
                const result = await openFilePicker({
                    extensions: ['file/*'],
                    multipleSelection: false,
                    pickerMode: 0,
                    forceSAF: true
                });
                if (File.exists(result.files[0])) {
                    const file = File.fromPath(result.files[0]);
                    close({ name: file.name, data: { url: file.path }, isPick: true });
                } else {
                    close(null);
                }
            } catch (err) {
                close(null);
            }
        } else if (item.type === 'checkbox' || item.type === 'switch') {
            // we dont want duplicate events so let s timeout and see if we clicking diretly on the checkbox
            const checkboxView = findCheckbox(event.object);
            clearCheckboxTimer();
            checkboxTapTimer = setTimeout(() => {
                checkboxView.checked = !checkboxView.checked;
            }, 10);
        } else {
            close(item);
        }
    }
    // the tapped view holds the checkbox (an app row), or its parent does (a row wrapped in a holder)
    function findCheckbox(target: unknown): CheckBox | null {
        if (!(target instanceof View)) {
            return null;
        }
        const parent = target.parent instanceof View ? target.parent : null;
        return target.getViewById<CheckBox>('checkbox') || parent?.getViewById<CheckBox>('checkbox') || null;
    }
    function getCheckbox(index: number) {
        const view = collectionView?.nativeView?.getViewForItemAtIndex(index);
        return view?.getViewById<CheckBox>('checkbox');
    }
    let ignoreNextOnCheckBoxChange = false;
    export function onCheckedChanged(item, event) {
        // DEV_LOG && console.log('onCheckedChanged', event.value, ignoreNextOnCheckBoxChange);
        clearCheckboxTimer();
        if (ignoreNextOnCheckBoxChange) {
            ignoreNextOnCheckBoxChange = false;
            return;
        }
        ignoreNextOnCheckBoxChange = true;
        if (item.group && options instanceof ObservableArray) {
            if (event.value) {
                item.value = true;
                options.setItem(options.indexOf(item), item);
                options.forEach((opt, index) => {
                    if (item !== opt && opt.group === item.group && opt.value === true) {
                        opt.value = false;
                        options.setItem(index, opt);

                        if (__IOS__) {
                            // dirty hack for now
                            getCheckbox(index).checked = false;
                        }
                    }
                });
            } else {
                // we dont allow to have none selected
                ignoreNextOnCheckBoxChange = false;
                const checkboxView = findCheckbox(event.object);
                checkboxView.checked = true;
                return;
            }
        } else if (onlyOneSelected && options instanceof ObservableArray) {
            if (event.value) {
                const oldSelected = currentlyCheckedItem;
                if (oldSelected === item) {
                    ignoreNextOnCheckBoxChange = false;
                    return;
                }
                DEV_LOG && console.log('onlyOneSelected', oldSelected);
                item.value = true;
                currentlyCheckedItem = item;
                if (oldSelected) {
                    const index = options.indexOf(oldSelected);
                    DEV_LOG && console.log('onlyOneSelected1', index);
                    if (index >= 0) {
                        oldSelected.value = false;
                        options.setItem(index, oldSelected);
                    }
                }
                options.setItem(options.indexOf(currentlyCheckedItem), currentlyCheckedItem);
            } else {
                // we dont allow to have none selected
                ignoreNextOnCheckBoxChange = false;
                const checkboxView = findCheckbox(event.object);
                checkboxView.checked = true;
                return;
            }
        }
        onCheckBox?.(item, event.value, event);
        ignoreNextOnCheckBoxChange = false;
    }
    onDestroy(() => {
        blurTextField();
    });
    function onTextFieldLoaded(event: EventData) {
        const textField = event.object;
        if (!(textField instanceof TextField)) {
            return;
        }
        setTimeout(() => {
            DEV_LOG && console.log('onTextFieldLoaded', autofocus);
            if (autofocus) {
                textField.requestFocus();
            } else {
                textField.clearFocus();
            }
        }, 0);
    }
    function blurTextField() {
        Utils.dismissSoftInput();
    }
    function setFilter(value: string) {
        filter = value;
    }
    function clearFilter() {
        blurTextField();
        filter = null;
    }
    function onCollectionLoaded(event: EventData) {
        if (event.object instanceof CollectionView) {
            event.object.setTemplateRowHeight('separator', separatorHeight);
            event.object.setTemplateRowHeight('tiles', tilesHeight);
            event.object.setTemplateRowHeight('footer', footerHeight);
        }
    }

    function defaultTemplate(item: OptionType) {
        if (item.type) {
            return item.type;
        }
        if (autoSizeListItem && item.icon) {
            return 'lefticon';
        }
        if (item.rightIcon) {
            return 'righticon';
        }
        return 'default';
    }
    function itemTemplateSelector(item: OptionType) {
        const template = defaultTemplate(item);
        return itemTemplateSelectorProp ? itemTemplateSelectorProp(item, template) : template;
    }
    function onDataPopulated(event) {
        if (selectedIndex !== undefined) {
            if (onlyOneSelected) {
                currentlyCheckedItem = options instanceof ObservableArray ? options.getItem(selectedIndex) : options[selectedIndex];
            }
            if (selectedIndex > 0) {
                event.object.scrollToIndex(selectedIndex, false);
            }
        }
    }
</script>

<gesturerootview columns={containerColumns} rows="auto" {...rootProps}>
    <gridlayout {backgroundColor} {borderRadius} columns={`${width}`} {height} rows="auto,auto,*" {...rest}>
        {#if title}
            {#if header}
                {@render header({ title })}
            {:else}
                <label class="actionBarTitle" fontWeight="bold" margin="10 10 0 10" text={title} />
            {/if}
        {/if}
        {#if showFilter}
            {#if filterSnippet}
                {@render filterSnippet({ autofocus, clearFilter, filter, onLoaded: onTextFieldLoaded, onReturnPress: blurTextField, setFilter })}
            {:else}
                <gridlayout borderColor={colorOutline} margin="10 10 0 10" row={1} {...filterProps}>
                    <textfield
                        autocapitalizationType="none"
                        backgroundColor="transparent"
                        hint={lc('search')}
                        placeholder={lc('search')}
                        returnKeyType="search"
                        text={filter}
                        variant="outline"
                        verticalTextAlignment="center"
                        onloaded={onTextFieldLoaded}
                        onreturnPress={blurTextField}
                        ontextChange={(event) => setFilter(event['value'])} />

                    <IconButton col={1} gray={true} horizontalAlignment="right" isHidden={!filter || filter.length === 0} size={40} text="mdi-close" verticalAlignment="middle" ontap={clearFilter} />
                </gridlayout>
            {/if}
        {/if}
        {#if toggleList?.length}
            {@const toggleColumns = Math.min(toggleList.length, 2)}
            <gridlayout
                borderBottomColor={hairline}
                borderBottomWidth={1}
                columns={Array(toggleColumns).fill('*').join(',')}
                padding="6 4 8 4"
                row={1}
                rows={Array(Math.ceil(toggleList.length / toggleColumns))
                    .fill('auto')
                    .join(',')}>
                {#each toggleList as toggle, index (toggle.id)}
                    <TogglePillComponent
                        col={index % toggleColumns}
                        horizontalAlignment="stretch"
                        icon={toggle.icon}
                        label={toggle.label}
                        row={Math.floor(index / toggleColumns)}
                        selected={toggle.selected}
                        ontap={() => {
                            toggle.selected = !toggle.selected;
                            onToggle?.(toggle);
                        }} />
                {/each}
            </gridlayout>
        {/if}
        <CollectionViewList
            bind:element={collectionView}
            {autoSize}
            {estimatedItemSize}
            {isScrollEnabled}
            {itemTemplateSelector}
            items={filteredOptions}
            row={2}
            {rowHeight}
            ondataPopulated={onDataPopulated}
            onloaded={onCollectionLoaded}
            ios:autoReloadItemOnLayout={autoReloadItemOnLayout}
            ios:contentInsetAdjustmentBehavior={2}
            {...templates}>
            {#snippet template_checkbox({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*,auto"
                    {fontSize}
                    {fontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'checkbox')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    ontap={(event) => onTap(item, event)}>
                    <checkbox
                        id="checkbox"
                        checked={item.value}
                        col={item.boxType === 'circle' ? 0 : 2}
                        ios:marginRight={10}
                        verticalAlignment="center"
                        {...checkboxProps}
                        oncheckedChange={(event) => onCheckedChanged(item, event)} />
                </Row>
            {/snippet}
            {#snippet template_switch({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*,auto"
                    {fontSize}
                    {fontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'switch')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    ontap={(event) => onTap(item, event)}>
                    <switch id="checkbox" checked={item.value} col={1} marginLeft={10} {...switchProps} oncheckedChange={(event) => onCheckedChanged(item, event)} />
                </Row>
            {/snippet}
            {#snippet template_righticon({ item })}
                <Row
                    {borderRadius}
                    columns="*,auto"
                    {fontSize}
                    {fontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'righticon')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    ontap={(event) => onTap(item, event)}>
                    <mdbutton class="icon-btn" col={1} text={item.rightIcon} variant="text" ontap={(event) => onRightTap(item, event)} />
                </Row>
            {/snippet}
            {#snippet template_lefticon({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*"
                    {fontSize}
                    {fontWeight}
                    {item}
                    mainCol={1}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'lefticon')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    ontap={(event) => onTap(item, event)}>
                    {#if lefticon}
                        {@render lefticon({ item })}
                    {:else}
                        <label
                            col={0}
                            color={item.iconColor || colorOnSurface}
                            fontFamily={item.iconFontFamily || $fonts.mdi}
                            fontSize={(item.iconFontSize || iconFontSize) * $fontScale}
                            paddingLeft="8"
                            text={item.icon}
                            verticalAlignment="center"
                            width={iconFontSize * 2} />
                    {/if}
                </Row>
            {/snippet}
            {#snippet template_image({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*"
                    {fontSize}
                    {fontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    title={item.name}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'image')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    ontap={(event) => onTap(item, event)}>
                    {#if image}
                        {@render image({ item })}
                    {:else}
                        <image borderRadius={4} col={0} marginBottom={5} marginRight={10} marginTop={5} src={item.image} />
                    {/if}
                </Row>
            {/snippet}
            {#snippet template_checkbox_image({ item })}
                <Row
                    {borderRadius}
                    columns="auto,*,auto"
                    {fontSize}
                    {fontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    mainCol={1}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    title={item.name}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'checkbox_image')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    ontap={(event) => onTap(item, event)}>
                    <checkbox
                        id="checkbox"
                        checked={item.value}
                        col={item.boxType === 'circle' ? 0 : 2}
                        verticalAlignment="center"
                        oncheckedChange={(event) => onCheckedChanged(item, event)} />
                    <image borderRadius={4} col={2} marginBottom={5} marginRight={10 + (item.imageMargin ?? 0)} marginTop={5} src={item.image} stretch="aspectFit" width={item.imageWidth ?? 50} />
                </Row>
            {/snippet}
            {#snippet children({ item })}
                <Row
                    {borderRadius}
                    {fontSize}
                    {fontWeight}
                    iconFontSize={item.iconFontSize || iconFontSize}
                    {item}
                    showBottomLine={showBorders}
                    {subtitleProps}
                    {titleHolderProps}
                    {titleProps}
                    {...getRowProps?.(item, 'default')}
                    {...templateProps}
                    onLongPress={getRowLongPress(item)}
                    onrightTap={(event) => onRightTap(item, event)}
                    ontap={(event) => onTap(item, event)} />
            {/snippet}
            {#snippet template_tiles({ item })}
                {@const tileColumns = item.columns ?? 3}
                <gridlayout
                    columns={Array(tileColumns).fill('*').join(',')}
                    padding="2 8"
                    rows={Array(Math.ceil(item.tiles.length / tileColumns))
                        .fill('*')
                        .join(',')}>
                    {#each item.tiles as tile, index (index)}
                        <gridlayout
                            col={index % tileColumns}
                            horizontalAlignment="stretch"
                            rippleColor={colorPrimary}
                            row={Math.floor(index / tileColumns)}
                            paddingTop={8}
                            rows="auto,*"
                            ontap={() => close(tile)}
                            onlongPress={(event) => onLongPress?.(tile, event)}>
                            <label
                                backgroundColor={tileIconBackground}
                                borderRadius={tileIconRadius}
                                color={tileIconColor || colorOnSurfaceVariant}
                                fontFamily={$fonts.mdi}
                                fontSize={24}
                                height={tileIconBackground ? tileIconSize : null}
                                horizontalAlignment="center"
                                text={tile.icon}
                                textAlignment="center"
                                verticalAlignment="top"
                                verticalTextAlignment="center"
                                width={tileIconBackground ? tileIconSize : null} />
                            <label color={colorOnSurface} fontSize={12} lineBreak="end" maxLines={2} paddingTop={4} row={1} text={tile.title} textAlignment="center" verticalAlignment="top" />
                        </gridlayout>
                    {/each}
                </gridlayout>
            {/snippet}
            {#snippet template_footer({ item })}
                <gridlayout borderTopColor={hairline} borderTopWidth={1} columns={item.tiles.map(() => '*').join(',')} margin="0 8">
                    {#each item.tiles as tile, index (index)}
                        <stacklayout
                            col={index}
                            horizontalAlignment="center"
                            orientation="horizontal"
                            rippleColor={colorPrimary}
                            verticalAlignment="middle"
                            ontap={() => close(tile)}
                            onlongPress={(event) => onLongPress?.(tile, event)}>
                            <label color={colorOnSurfaceVariant} fontFamily={$fonts.mdi} fontSize={18} text={tile.icon} verticalAlignment="middle" />
                            <label color={colorOnSurfaceVariant} fontSize={13} paddingLeft={6} text={tile.title} verticalAlignment="middle" />
                        </stacklayout>
                    {/each}
                </gridlayout>
            {/snippet}
            {#snippet template_separator()}
                <gridlayout>
                    <absolutelayout backgroundColor={hairline} height={1} margin="0 12" verticalAlignment="middle" />
                </gridlayout>
            {/snippet}
        </CollectionViewList>
    </gridlayout>
</gesturerootview>
