<script module lang="ts">
    import type { TextField } from '@nativescript-community/ui-textfield';
    import { Utils } from '@nativescript/core';
    import { onDestroy } from 'svelte';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { lc } from '~/helpers/locale';
    import { colors } from '~/variables';
</script>

<script lang="ts">
    interface Props {
        refresh: (force?: boolean, filter?: string) => void;
        visible?: boolean;
        /** debounce, in ms, before `refresh` is called while typing */
        delay?: number;
        /** minimum number of characters to start searching */
        minLength?: number;
        /** when false the field stays visible after the clear button is tapped (page level search field) */
        hideOnClear?: boolean;
    }
    let { delay = 500, hideOnClear = true, minLength = 2, refresh, visible = $bindable(false) }: Props = $props();

    const { colorBackground } = $derived($colors);
    let searchTF: NativeViewElementNode<TextField>;
    let filter: string = $state(null);

    export function showSearch() {
        visible = true;
        searchTF?.nativeView?.requestFocus();
    }
    export function hideSearch() {
        clearSearch();
    }
    function blurTextField() {
        Utils.dismissSoftInput();
    }
    export function unfocusSearch() {
        if (searchAsTypeTimer) {
            clearTimeout(searchAsTypeTimer);
            searchAsTypeTimer = null;
        }
        blurTextField();
    }
    let searchAsTypeTimer;
    function clearSearch(clearQuery = true, hideSearch = true) {
        // DEV_LOG && console.log('clearSearch', clearQuery, hideSearch);
        if (searchAsTypeTimer) {
            clearTimeout(searchAsTypeTimer);
            searchAsTypeTimer = null;
        }
        const needsRefresh = filter?.length > 0;
        if (clearQuery) {
            if (filter?.length) {
                filter = null;
            }
            searchTF.nativeView.text = '';
        }
        if (hideSearch) {
            searchTF?.nativeView?.clearFocus();
            visible = false;
        }
        if (needsRefresh) {
            refresh(false, undefined);
        }
    }
    // android: a padding set on the view resets the left one of the outline box, so only the end of the edit text is padded
    function padClearButton() {
        const editText = searchTF?.nativeView?.android?.getEditText();
        if (editText) {
            editText.setPadding(editText.getPaddingLeft(), editText.getPaddingTop(), Utils.layout.toDevicePixels(45), editText.getPaddingBottom());
        }
    }
    function onTextChanged(text: string) {
        const query = text.toLowerCase();
        // DEV_LOG && console.log('onTextChanged', query, filter);
        if (query !== filter) {
            if (query) {
                if (searchAsTypeTimer) {
                    clearTimeout(searchAsTypeTimer);
                    searchAsTypeTimer = null;
                }
                if (query.length >= minLength) {
                    searchAsTypeTimer = setTimeout(() => {
                        searchAsTypeTimer = null;
                        refresh(false, query);
                    }, delay);
                } else {
                    // the timeout lets svelte apply the changes first
                    setTimeout(() => {
                        clearSearch(false, false);
                    }, 0);

                    if (query.length === 0 && filter?.length > 0) {
                        unfocusSearch();
                    }
                }
            }
            filter = query;
        }
    }
    onDestroy(() => {
        blurTextField();
    });
</script>

<gridlayout backgroundColor={colorBackground} col={1} colSpan={2} visibility={visible ? 'visible' : 'hidden'}>
    <textfield
        bind:this={searchTF}
        autocapitalizationType="none"
        hint={lc('search')}
        ios:paddingRight={45}
        placeholder={lc('search')}
        returnKeyType="search"
        variant="outline"
        onloaded={padClearButton}
        onreturnPress={blurTextField}
        ontextChange={(event) => onTextChanged(event['value'])}
    />
    <mdbutton
        class="actionBarButton"
        height={40}
        horizontalAlignment="right"
        marginTop={8}
        text="mdi-close"
        variant="text"
        visibility={filter?.length > 0 ? 'visible' : 'hidden'}
        width={40}
        ontap={() => clearSearch(true, hideOnClear)} />
</gridlayout>
