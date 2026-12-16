<script lang="ts">
    import { lc } from '~/helpers/locale';
    import { fontScale } from '~/variables';

    export interface LoadingIndicatorProps {
        showButton?: boolean;
        title?: string;
        text?: string;
        progress?: number;
        onButtonTap?: () => void;
    }
    // reassigned by `update`: the instance is created imperatively and has no parent to pass new props
    let { onButtonTap = null, progress = null, showButton = false, text = null, title = null }: LoadingIndicatorProps = $props();

    export function update(props: LoadingIndicatorProps) {
        if ('showButton' in props) {
            showButton = props.showButton;
        }
        if ('title' in props) {
            title = props.title;
        }
        if ('text' in props) {
            text = props.text;
        }
        if ('progress' in props) {
            progress = props.progress;
        }
        if ('onButtonTap' in props) {
            onButtonTap = props.onButtonTap;
        }
    }
    export function current() {
        return { onButtonTap, progress, showButton, text, title };
    }
</script>

<gesturerootview columns="auto,*" padding={20} rows="auto,auto,auto">
    <label colSpan={2} fontSize={20 * $fontScale} fontWeight="bold" padding={10} text={title} textWrap={true} verticalAlignment="middle" visibility={title ? 'visible' : 'collapse'} />
    <activityindicator busy={true} row={1} visibility={progress === null ? 'visible' : 'collapse'} />
    <label col={1} fontSize={16 * $fontScale} padding={10} row={1} {text} textWrap={true} verticalAlignment="middle" />
    <progress colSpan={2} margin="10 10 0 10" maxValue={100} row={2} value={progress} visibility={progress !== null ? 'visible' : 'collapse'} />
    <mdbutton colSpan={2} horizontalAlignment="right" row={3} text={lc('cancel')} variant="text" visibility={showButton ? 'visible' : 'collapse'} ontap={onButtonTap} />
</gesturerootview>
