<script lang="ts">
    import { Frame } from '@nativescript/core';
    import type { LineBreak } from '@nativescript-community/ui-label';
    import { showError } from '@shared/utils/showError';
    import { closeModal, conditionalEvent, fade, goBack } from '@shared/utils/svelte/ui';
    import type { Snippet } from 'svelte';
    import { onMount } from 'svelte';
    import { windowInset } from '~/variables';

    interface Props {
        title?: string;
        showMenuIcon?: boolean;
        canGoBack?: boolean;
        forceCanGoBack?: boolean;
        modalWindow?: boolean;
        disableBackButton?: boolean;
        labelsDefaultVisualState?: string;
        buttonsDefaultVisualState?: string;
        clazz?: string;
        onGoBack?: () => void;
        /** Called by the close button of a `modalWindow` instead of closing the modal. */
        onClose?: () => void;
        onTitleTap?: (event) => void;
        /** Adds the top window inset as a margin on Android; turn off to handle the inset with a `paddingTop`. */
        useInsetMargin?: boolean;
        /** The `lineBreak` of the title; `null` leaves it alone. */
        titleLineBreak?: LineBreak;
        /** Listens to taps, so they do not reach the views under the bar. */
        blockTouches?: boolean;
        titleProps?: object;
        children?: Snippet;
        left?: Snippet;
        center?: Snippet;
        bottom?: Snippet;
        [key: string]: any;
    }
    const {
        blockTouches = false,
        bottom,
        buttonsDefaultVisualState = null,
        canGoBack: canGoBackProp = false,
        center,
        children,
        clazz = '',
        disableBackButton = false,
        forceCanGoBack = false,
        labelsDefaultVisualState = null,
        left,
        modalWindow = false,
        onClose = null,
        onGoBack = null,
        onTitleTap = null,
        showMenuIcon = false,
        title = null,
        titleLineBreak = 'end',
        titleProps,
        useInsetMargin = true,
        ...rest
    }: Props = $props();

    let hasHistory = $state(false);
    const canGoBack = $derived(hasHistory || canGoBackProp);

    onMount(() => {
        const frame = Frame.topmost();
        hasHistory = frame?.canGoBack() || !!frame?.currentEntry;
    });
    function onMenuIcon() {
        try {
            if (onGoBack) {
                onGoBack();
            } else if (modalWindow) {
                if (onClose) {
                    onClose();
                } else {
                    closeModal(undefined);
                }
            } else {
                goBack();
            }
        } catch (error) {
            showError(error);
        }
    }
    const menuIcon = $derived(modalWindow ? 'mdi-close' : forceCanGoBack || canGoBack ? (__IOS__ ? 'mdi-chevron-left' : 'mdi-arrow-left') : 'mdi-menu');
    const menuIconVisible = $derived(((forceCanGoBack || canGoBack || modalWindow) && !disableBackButton) || showMenuIcon);
</script>

<gridlayout
    class={'actionBar ' + clazz}
    columns="auto,*, auto"
    paddingLeft={4}
    paddingRight={4}
    rows="*"
    {...rest}
    use:conditionalEvent={{ condition: blockTouches, event: 'tap', callback: () => {} }}
    transition:fade={{ duration: 300 }}
    android:marginTop={useInsetMargin ? $windowInset.top : 0}>
    <label
        class={'actionBarTitle ' + clazz}
        autoFontSize={true}
        col={1}
        {...titleLineBreak ? { lineBreak: titleLineBreak } : {}}
        maxLines={2}
        paddingLeft={menuIconVisible ? 0 : 16}
        text={title || ''}
        textAlignment="left"
        verticalTextAlignment="center"
        visibility={!!title ? 'visible' : 'hidden'}
        {...titleProps}
        defaultVisualState={labelsDefaultVisualState}
        use:conditionalEvent={{ condition: !!onTitleTap, event: 'tap', callback: onTitleTap }} />
    <stacklayout col={0} orientation="horizontal">
        {@render left?.()}
        <mdbutton
            class={'actionBarButton ' + clazz}
            defaultVisualState={buttonsDefaultVisualState}
            text={menuIcon}
            variant="text"
            visibility={menuIconVisible ? 'visible' : 'collapse'}
            ontap={onMenuIcon} />
    </stacklayout>
    <stacklayout col={2} orientation="horizontal">
        {@render children?.()}
    </stacklayout>
    {@render center?.()}
    {@render bottom?.()}
</gridlayout>
