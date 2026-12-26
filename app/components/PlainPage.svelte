<script lang="ts">
    import type { Snippet } from 'svelte';

    const { children, id = undefined }: { children?: Snippet; id?: string } = $props();
</script>

<page {id} actionBarHidden={true}>
    {@render children?.()}
</page>
