<!--
    The page of a list of settings: search, section grouping, refresh, window insets and the tap handling. It draws
    no row itself: the rows come from `templates` (`template_<key>` snippets, `children` for the default one), so an
    app that gives its own owns all of them. `BaseSettingsPage` is this page with the default rows.
-->
<script module lang="ts">
    import { lc } from '@nativescript-community/l';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { CheckBox } from '@nativescript-community/ui-checkbox';
    import type { CollectionView } from '@nativescript-community/ui-collectionview';
    import CollectionViewList from '@nativescript-community/ui-collectionview/svelte5/CollectionView.svelte';
    import { ApplicationSettings, ObservableArray } from '@nativescript/core';
    import type { Component, Snippet } from 'svelte';
    import ActionBarSearch from '@shared/components/ActionBarSearch.svelte';
    import CActionBar from '@shared/components/CActionBar.svelte';
    import PlainPage from '@shared/components/PlainPage.svelte';
    import { updateRowPositions } from '@shared/utils/groupedRows';
    import { type SettingItem, type SettingsContext, type SettingsHandler, defaultSettingsHandlers, getItemOptions } from '@shared/utils/settingsHandlers';
    import { showError } from '@shared/utils/showError';
    import { onLanguageChanged } from '~/helpers/locale';
    import { onThemeChanged } from '~/helpers/theme';
    import { onFontScaleChanged, windowInset } from '~/variables';

    export type ItemHandlerResult = boolean | void | Promise<boolean | void>;
    /** What the rows of a page (and its handlers) can call. */
    export interface SettingsPageContext extends SettingsContext {
        getDescription: (item: SettingItem) => string;
        /** The tap on a row: checkbox and switch rows toggle, the others go through the handlers, then `onItemTap`. */
        onTap: (item: SettingItem, event: any) => Promise<void>;
        onLongPress: (item: SettingItem, event: any) => Promise<void>;
        /** The change of the checkbox or switch of a row. */
        onCheckBox: (item: SettingItem, event: any) => Promise<void>;
        onRightIconTap: (item: SettingItem, event: any) => Promise<void>;
        refresh: (force?: boolean, filter?: string) => void;
        readonly collectionView: NativeViewElementNode<CollectionView>;
    }

    export interface Props {
        id?: string;
        /** The page element, wrapping the content. With an `appBar` snippet, the app also takes the bar over (the default bar and its search are not created). */
        pageComponent?: Component<any>;
        title?: string;
        showSearch?: boolean;
        searchEnabled?: boolean;
        // source of options (preferred: optionsProvider)
        options?: any[];
        optionsProvider?: () => any[];
        /** backward compatibility */
        items?: ObservableArray<any>;
        getSubSettings?: (id: string) => any[];
        collectionViewProps?: any;
        /** Gives each row its `position` in its section (first, middle, last, only), to draw the rows as grouped cards. */
        groupRows?: boolean;
        /** `backgroundColor` and `props` for the slider popovers, to restyle them. */
        sliderPopoverStyle?: { backgroundColor?: string; props?: any };
        getTitle?: (item: any) => string;
        getDescription?: (item: any) => string;
        searchItemsProvider?: (items: any[], filter: string) => any[];
        itemTemplateSelector?: (item: any, index?: number, items?: any) => string;
        /** What a tap on an item does first, in this order: the first to return `true` stops the chain (and `onItemTap`). The default ones persist the `setting` items and open the sub settings. */
        handlers?: SettingsHandler[];
        // return true when handled
        onItemTap?: (item: any, event: any) => ItemHandlerResult;
        onItemLongPress?: (item: any, event: any) => ItemHandlerResult;
        onRightIconTap?: (item: any, event: any) => ItemHandlerResult;
        onCheckBox?: (item: any, event: any) => ItemHandlerResult;
        /** Replaces the action bar. */
        appBar?: Snippet;
        /** Buttons of the default action bar. */
        actionBarButtons?: Snippet;
        /** The rows of the list, as `template_<key>` snippets (`children` is the default one): the page draws none by itself. */
        templates?: Record<string, Snippet<[{ item: any; index: number }]>>;
        /** Receives what the rows can call, when the page is created. */
        context?: SettingsPageContext;
        [key: string]: any;
    }
</script>

<script lang="ts">
    // `showSearch` is bound to the search field of the action bar
    let {
        actionBarButtons,
        appBar,
        collectionViewProps = {},
        context = $bindable(),
        getDescription = (item) => (typeof item.description === 'function' ? item.description(item) : item.description),
        getSubSettings = null,
        getTitle = (item) => {
            switch (item.id) {
                case 'token':
                    return lc(item.token);
                default:
                    return item.title;
            }
        },
        groupRows = false,
        handlers = defaultSettingsHandlers,
        id = 'settingsPage',
        items = null,
        itemTemplateSelector = defaultItemplateSelector,
        onCheckBox = null,
        onItemLongPress = null,
        onItemTap,
        onRightIconTap = null,
        options = null,
        optionsProvider = null,
        pageComponent: Page = PlainPage,
        searchEnabled = false,
        searchItemsProvider = null,
        showSearch = $bindable(false),
        sliderPopoverStyle = {},
        templates = {},
        title = null,
        ...rest
    }: Props = $props();

    let collectionView: NativeViewElementNode<CollectionView> = $state();
    let search: ReturnType<typeof ActionBarSearch> = $state();
    let checkboxTapTimer;
    let searchFilter: string = null;
    let displayedItems = $state.raw(new ObservableArray<SettingItem>([]));

    function defaultItemplateSelector(item: any, index?: number, items?: any): string {
        if (item.type) {
            if (item.type === 'prompt' || item.type === 'slider') {
                return 'default';
            }
            return item.type;
        }
        if (item.icon) {
            return 'leftIcon';
        }
        return 'default';
    }
    function templateSelector(item: any, index?: number): string {
        return itemTemplateSelector(item, index, templateSelector);
    }

    function normalizeSearchText(value) {
        return (value ?? '').toString().toLocaleLowerCase();
    }
    function resolveItemText(item, value) {
        if (typeof value === 'function') {
            try {
                return value(item);
            } catch {
                return '';
            }
        }
        return value;
    }
    function getSearchText(item, parent = null) {
        return [parent?.title, parent?.description, item.title, item.description, item.full_description, item.key, item.id]
            .map((value) => resolveItemText(item, value))
            .filter((value) => value !== undefined && value !== null)
            .join(' ');
    }
    function isSearchableItem(item) {
        return item && item.type !== 'header' && item.type !== 'sectionheader' && !!(item.title || item.description || item.full_description || item.key);
    }

    function appendSearchSection(result, title, sectionKeys) {
        if (!title || sectionKeys.has(title)) return;
        sectionKeys.add(title);
        result.push({ type: 'sectionheader', title });
    }

    function defaultSearchItemsProvider(allItems: any[], filter: string) {
        const query = normalizeSearchText(filter);
        if (!query || query.length < 2) return allItems;

        const result = [];
        const sectionKeys = new Set<string>();
        let currentSection = null;

        allItems.forEach((item) => {
            if (item.type === 'header') return;
            if (item.type === 'sectionheader') {
                currentSection = item;
                return;
            }

            const matchesItem = isSearchableItem(item) && normalizeSearchText(getSearchText(item)).includes(query);
            const itemOptions = getItemOptions(item, getSubSettings);
            const childMatches = itemOptions?.filter((child) => isSearchableItem(child) && normalizeSearchText(getSearchText(child, item)).includes(query)) || [];

            if (matchesItem) {
                appendSearchSection(result, currentSection?.title || title || 'Settings', sectionKeys);
                result.push(item);
            }
            if (childMatches.length) {
                appendSearchSection(result, item.title || currentSection?.title || title || 'Settings', sectionKeys);
                result.push(...childMatches);
            }
        });

        return result;
    }

    function resolveSourceItems(): any[] {
        if (items) {
            return Array.from(items);
        }
        if (optionsProvider) {
            return optionsProvider() || [];
        }
        return options || [];
    }

    function isGroupedRow(item) {
        return !!item && item.type !== 'header' && item.type !== 'sectionheader';
    }

    function rebuildDisplayedItems() {
        const source = resolveSourceItems();
        const provider = searchItemsProvider || defaultSearchItemsProvider;
        const visibleItems = searchEnabled && searchFilter?.length > 1 ? provider(source, searchFilter) : source;
        if (groupRows) {
            updateRowPositions((index) => visibleItems[index], visibleItems.length, isGroupedRow);
        }
        displayedItems = new ObservableArray(visibleItems);
    }

    function clearCheckboxTimer() {
        if (checkboxTapTimer) {
            clearTimeout(checkboxTapTimer);
            checkboxTapTimer = null;
        }
    }

    export function refresh(force?: boolean, filter?: string) {
        if (arguments.length > 1) {
            searchFilter = filter;
        }
        rebuildDisplayedItems();
        collectionView?.nativeView?.refresh();
    }

    export function refreshVisibleItems() {
        collectionView?.nativeView?.refreshVisibleItems();
    }

    export function updateItem(item, key = 'key') {
        // lets the app push the new value where it is actually consumed (a service, a native decoder…)
        item?.onUpdate?.(key, item[key], item.default);
        const itemKey = item?.[key] !== undefined ? item[key] : (item?.key ?? item?.id);
        const index = displayedItems?.findIndex((it) => it === item || (itemKey !== undefined && (it[key] === itemKey || it.key === itemKey || it.id === itemKey)));
        if (index !== -1) {
            displayedItems.setItem(index, item);
        }
    }

    export function showSearchBar() {
        search?.showSearch();
    }
    export function hideSearchBar() {
        search?.hideSearch();
    }

    async function handleItemTap(item, event) {
        if (item.type === 'checkbox' || item.type === 'switch') {
            const checkboxView: CheckBox = event.object?.parent?.getViewById?.('checkbox');
            if (checkboxView?.isEnabled) {
                clearCheckboxTimer();
                checkboxTapTimer = setTimeout(() => {
                    checkboxView.checked = !checkboxView.checked;
                }, 10);
            }
            return;
        }

        for (const handler of handlers) {
            if (await handler(item, event, pageContext)) return;
        }
        await onItemTap?.(item, event);
    }

    async function handleItemLongPress(item, event) {
        await onItemLongPress?.(item, event);
    }

    let ignoreNextOnCheckBoxChange = false;
    async function handleOnCheckBox(item, event) {
        if (ignoreNextOnCheckBoxChange || item.value === event.value) return;

        const value = event.value;
        item.value = value;
        clearCheckboxTimer();

        try {
            ignoreNextOnCheckBoxChange = true;
            const handled = (await onCheckBox?.(item, event)) === true;
            if (!handled) {
                if (item.store) {
                    item.store.set(value);
                } else if (item.key || item.id) {
                    ApplicationSettings.setBoolean(item.key || item.id, value);
                }
            }
        } catch (error) {
            showError(error);
        } finally {
            ignoreNextOnCheckBoxChange = false;
        }
    }

    async function handleRightIconTap(item, event) {
        const needsUpdate = await (onRightIconTap ? onRightIconTap(item, event) : item.onRightIconTap?.(item, event));
        if (needsUpdate) {
            updateItem(item);
        }
    }

    // reads the props when called: they can change after the page is created
    const pageContext: SettingsPageContext = {
        getTitle: (item) => getTitle(item),
        getDescription: (item) => getDescription(item),
        getSubSettings: (subSettingsId) => getSubSettings?.(subSettingsId),
        get sliderPopoverStyle() {
            return sliderPopoverStyle;
        },
        updateItem,
        onTap: handleItemTap,
        onLongPress: handleItemLongPress,
        onCheckBox: handleOnCheckBox,
        onRightIconTap: handleRightIconTap,
        refresh,
        get collectionView() {
            return collectionView;
        }
    };
    context = pageContext;

    onFontScaleChanged(refreshVisibleItems);
    onThemeChanged(() => refresh());
    onLanguageChanged(() => refresh());
</script>

<Page {id}>
    {@render appBar?.()}
    <!-- the insets come from the store rather than the `pageContent` css variables, which not every app defines -->
    <gridlayout class="pageContent" paddingLeft={$windowInset.left} paddingRight={$windowInset.right} rows="auto,*">
        <CollectionViewList
            id="settingsCollectionView"
            bind:element={collectionView}
            accessibilityValue="settingsCV"
            itemTemplateSelector={templateSelector}
            items={displayedItems}
            row={1}
            android:paddingBottom={$windowInset.bottom}
            {...collectionViewProps}
            {...rest}
            {...templates} />

        {#if !appBar}
            <CActionBar canGoBack modalWindow={showSearch} onGoBack={showSearch ? () => hideSearchBar() : null} {title}>
                {@render actionBarButtons?.()}
                {#if searchEnabled}
                    <mdbutton class="actionBarButton" text="mdi-magnify" variant="text" ontap={() => showSearchBar()} />
                {/if}
                {#snippet center()}
                    <ActionBarSearch bind:this={search} {refresh} bind:visible={showSearch} />
                {/snippet}
            </CActionBar>
        {/if}
    </gridlayout>
</Page>
