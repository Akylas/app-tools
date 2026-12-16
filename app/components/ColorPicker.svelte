<script module lang="ts">
    import { ApplicationSettings, Color, type TapGestureEventData, Utils } from '@nativescript/core';

    import { Align, type Canvas, type CanvasView, LinearGradient, Paint, Path, RectF, Style, TileMode } from '@nativescript-community/ui-canvas';

    import { lc, lu } from '@nativescript-community/l';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte5';
    import { onMount, untrack } from 'svelte';
    import { colors, screenWidthDips } from '~/variables';
    const SLIDER_HEIGHT = 32;
    const THUMB_RADIUS = 14;
    const MAIN_COLOR_SIZE = 70;
    const SAVED_THUMB_RADIUS = MAIN_COLOR_SIZE / 2 / 2;
    // keeps sliders out of the system back-gesture zones at the screen edges
    const HORIZONTAL_PADDING = 32;
    const CHECKER_LIGHT = '#ffffff';
    const CHECKER_DARK = '#cccccc';
    const paint = new Paint();
    const strokePaint = new Paint();
    strokePaint.setStyle(Style.STROKE);
    strokePaint.setStrokeWidth(3);

    const SETTINGS_COLORS_SAVED = 'color_picker_saved';
</script>

<script lang="ts">
    import type { Pager } from '@nativescript-community/ui-pager';
    import { chunk } from '@shared/utils/batch';
    import { formatHex, hsvToRgb, parseHex, rgbToHsv } from '@shared/utils/color';

    const { colorOnSurfaceVariant, colorOutlineVariant } = $derived($colors);

    interface HSVA {
        h: number;
        s: number;
        v: number;
        a: number;
    }

    type Mode = 'grid' | 'spectrum' | 'sliders' | 'hue';
    interface Props {
        modes?: string[];
        mode?: Mode;
        color?: Color | string;
        alphaSupport?: boolean;
        [key: string]: any;
    }
    let { alphaSupport = true, color = 'red', mode = $bindable('grid'), modes = ['grid' /* , 'spectrum' */, 'hue', 'sliders'], ...rest }: Props = $props();

    const tabs = $derived<{ id: Mode; title: string }[]>([
        { id: 'grid' as const, title: lc('color_grid') },
        { id: 'spectrum' as const, title: lc('spectrum') },
        { id: 'hue' as const, title: lc('hue') },
        { id: 'sliders' as const, title: lc('sliders') }
    ].filter((tab) => modes.indexOf(tab.id) !== -1));

    let spectrumCanvas: NativeViewElementNode<CanvasView> = $state();
    let hvSquare: NativeViewElementNode<CanvasView> = $state(); // Add this
    let hueBarCanvas: NativeViewElementNode<CanvasView> = $state(); // Add this
    let alphaCanvas: NativeViewElementNode<CanvasView> = $state();
    let redCanvas: NativeViewElementNode<CanvasView> = $state();
    let greenCanvas: NativeViewElementNode<CanvasView> = $state();
    let blueCanvas: NativeViewElementNode<CanvasView> = $state();
    let gridCanvas: NativeViewElementNode<CanvasView> = $state();
    let colorsPager: NativeViewElementNode<Pager> = $state();

    // the color is only the initial one: the picker owns it from then on
    const initialColor = untrack(() => (color instanceof Color ? color : new Color(color)));
    let currentColor: Color = $state.raw(initialColor);
    let hexText = $state(initialColor.hex);
    let hexInvalid = $state(false);

    const hsva: HSVA = $state({
        h: 210,
        s: 1,
        v: 1,
        a: 1
    });
    updateFromHex();

    const saved: string[] = $state(JSON.parse(ApplicationSettings.getString(SETTINGS_COLORS_SAVED, '["black","blue", "green", "orange", "red", "pink"]')));
    let savedPerPage = $state(Math.floor((screenWidthDips - 28 - 2 * HORIZONTAL_PADDING) / (2 * SAVED_THUMB_RADIUS)) * 2);
    const headerProps = $derived({ color: colorOnSurfaceVariant, fontSize: 15, fontWeight: 'bold', padding: '10 0 4 0' });
    const pagedSavedColors = $derived(chunk(saved.concat('add'), savedPerPage));

    const channelValues = $derived(hsvToRgb(hsva.h, hsva.s, hsva.v));

    function clamp(value: number, min: number, max: number) {
        return Math.max(min, Math.min(max, value));
    }

    onMount(() => {
        savedPerPage = Math.floor((screenWidthDips - 28 - 2 * HORIZONTAL_PADDING) / (2 * SAVED_THUMB_RADIUS)) * 2;
    });

    function currentRgb(value = hsva) {
        return hsvToRgb(hsva.h, hsva.s, hsva.v);
    }

    function hsvaToHex(value = hsva) {
        const rgb = currentRgb(value);
        return formatHex(rgb, hsva.a);
    }

    function updateHex(syncText = true) {
        currentColor = new Color(hsvaToHex());
        if (syncText) {
            hexText = currentColor.hex;
            hexInvalid = false;
        }
        invalidateAll();
    }

    function onHexChange(event) {
        const text: string = event.value ?? '';
        if (text.trim().toUpperCase() === currentColor.hex) {
            hexInvalid = false;
            return;
        }
        const parsed = parseHex(text);
        hexInvalid = !parsed;
        if (!parsed) {
            return;
        }
        const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
        Object.assign(hsva, { h: hsv.h, s: hsv.s, v: hsv.v, a: alphaSupport ? parsed.a : hsva.a });
        updateHex(false);
    }

    function updateFromHex() {
        const clean = currentColor.hex.replace('#', '');

        if (clean.length !== 6 && clean.length !== 8) {
            return;
        }

        const red = parseInt(clean.substring(0, 2), 16);

        const green = parseInt(clean.substring(2, 4), 16);

        const blue = parseInt(clean.substring(4, 6), 16);

        let alpha = 1;

        if (clean.length === 8) {
            alpha = parseInt(clean.substring(6, 8), 16) / 255;
        }

        const hsv = rgbToHsv(red, green, blue);

        Object.assign(hsva, { h: hsv.h, s: hsv.s, v: hsv.v, a: alpha });

        hexText = currentColor.hex;
        hexInvalid = false;
        invalidateAll();
    }

    function invalidateAll() {
        spectrumCanvas?.nativeView.invalidate();
        hueBarCanvas?.nativeView.invalidate();
        hvSquare?.nativeView.invalidate();
        alphaCanvas?.nativeView.invalidate();
        redCanvas?.nativeView.invalidate();
        greenCanvas?.nativeView.invalidate();
        blueCanvas?.nativeView.invalidate();
        gridCanvas?.nativeView.invalidate();
    }

    /* ----------------------------
    SPECTRUM
---------------------------- */

    const WHITE_STOP = 0.38;
    const BLACK_STOP = 1 - WHITE_STOP;

    function spectrumToColor(position: number) {
        // white -> pure color
        if (position <= WHITE_STOP) {
            return {
                s: position / WHITE_STOP,
                v: 1
            };
        }

        // pure color -> black
        const normalized = (position - WHITE_STOP) / (1 - WHITE_STOP);

        return {
            s: 1,
            v: 1 - normalized
        };
    }

    function colorToSpectrumX(hue: number, saturation: number, value: number, targetRgb: { r: number; g: number; b: number }) {
        // Candidate 1: Keep saturation, force to full brightness (V=1)
        // This sits on the White -> Pure Color segment
        const rgb1 = hsvToRgb(hue, saturation, 1);
        const dist1 = Math.abs(rgb1.r - targetRgb.r) + Math.abs(rgb1.g - targetRgb.g) + Math.abs(rgb1.b - targetRgb.b);

        // Candidate 2: Keep brightness, force to full saturation (S=1)
        // This sits on the Pure Color -> Black segment
        const rgb2 = hsvToRgb(hue, 1, value);
        const dist2 = Math.abs(rgb2.r - targetRgb.r) + Math.abs(rgb2.g - targetRgb.g) + Math.abs(rgb2.b - targetRgb.b);

        if (dist1 <= dist2) {
            // Closer to the white->color side
            return saturation * WHITE_STOP;
        } else {
            // Closer to the color->black side
            return WHITE_STOP + (1 - value) * (1 - WHITE_STOP);
        }
    }

    function drawSpectrum(args) {
        const canvas: Canvas = args.canvas;
        const width = canvas.getWidth();
        const height = canvas.getHeight();

        const hueGradient = new LinearGradient(
            0,
            0,
            0,
            height,
            [new Color('#ff0000'), new Color('#ffff00'), new Color('#00ff00'), new Color('#00ffff'), new Color('#0000ff'), new Color('#ff00ff'), new Color('#ff0000')],
            null,
            TileMode.CLAMP
        );

        paint.setShader(hueGradient);

        canvas.drawRect(new RectF(0, 0, width, height), paint);

        const valueGradient = new LinearGradient(0, 0, width, 0, [new Color('#ffffffff'), new Color('#ffffff00'), new Color('#000000ff')], [0, WHITE_STOP, 1], TileMode.CLAMP);

        paint.setShader(valueGradient);

        canvas.drawRect(new RectF(0, 0, width, height), paint);

        paint.setShader(null);

        /* ----------------------------
            THUMB POSITION
            exact inverse mapping using RGB distance
        ---------------------------- */
        const rgb = currentRgb(); // Add this line

        // Update this line to pass height, s, v, and rgb
        const thumbX = colorToSpectrumX(hsva.h, hsva.s, hsva.v, rgb) * width;
        const thumbY = (hsva.h / 360) * height;

        paint.setStyle(Style.FILL);
        paint.setColor(new Color(hsvaToHex()));

        canvas.drawCircle(thumbX, thumbY, THUMB_RADIUS - 2, paint);

        strokePaint.setColor(new Color('white'));

        canvas.drawCircle(thumbX, thumbY, THUMB_RADIUS - 2, strokePaint);
    }

    function onSpectrumTouch(args) {
        const canvas = args.object;

        if (__ANDROID__ && args.action !== 'up') {
            args.view?.parent?.nativeViewProtected.requestDisallowInterceptTouchEvent(true);
        }

        const width = Math.floor(Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredWidth()));

        const height = Math.floor(Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredHeight()));

        const touchX = clamp(args.getX(), 0, width);
        const touchY = clamp(args.getY(), 0, height);

        const position = touchX / width;

        const result = spectrumToColor(position);

        hsva.s = clamp(result.s, 0, 1);
        hsva.v = clamp(result.v, 0, 1);

        hsva.h = clamp((touchY / height) * 360, 0, 360);

        updateHex();
    }

    /* ----------------------------
        SATURATION / VALUE SQUARE
    ---------------------------- */

    function drawSvSquare(args) {
        const canvas: Canvas = args.canvas;
        const width = canvas.getWidth();
        const height = canvas.getHeight();

        // 1. Base layer: The current Pure Hue
        const pureColor = hsvToRgb(hsva.h, 1, 1);
        paint.setStyle(Style.FILL);
        paint.setColor(new Color(255, pureColor.r, pureColor.g, pureColor.b));
        canvas.drawRect(new RectF(0, 0, width, height), paint);

        // 2. Overlay White gradient (Left to Right: White -> Transparent)
        const whiteGradient = new LinearGradient(0, 0, width, 0, [new Color('#ffffffff'), new Color('#ffffff00')], null, TileMode.CLAMP);
        paint.setShader(whiteGradient);
        canvas.drawRect(new RectF(0, 0, width, height), paint);

        // 3. Overlay Black gradient (Top to Bottom: Transparent -> Black)
        const blackGradient = new LinearGradient(0, 0, 0, height, [new Color('#00000000'), new Color('#000000ff')], null, TileMode.CLAMP);
        paint.setShader(blackGradient);
        canvas.drawRect(new RectF(0, 0, width, height), paint);

        // THUMB POSITION (Exact 1:1 mathematical mapping - no guessing!)
        const thumbX = hsva.s * width;
        const thumbY = (1 - hsva.v) * height; // Top is V=1, Bottom is V=0

        paint.setShader(null);
        paint.setStyle(Style.FILL);
        paint.setColor(new Color(hsvaToHex()));
        canvas.drawCircle(thumbX, thumbY, THUMB_RADIUS - 2, paint);

        strokePaint.setColor(new Color('white'));
        canvas.drawCircle(thumbX, thumbY, THUMB_RADIUS - 2, strokePaint);
    }

    function onSvSquareTouch(args) {
        const canvas = args.object;
        if (__ANDROID__ && args.action !== 'up') {
            args.view?.parent?.nativeViewProtected.requestDisallowInterceptTouchEvent(true);
        }

        const width = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredWidth());
        const height = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredHeight());

        const touchX = clamp(args.getX(), 0, width);
        const touchY = clamp(args.getY(), 0, height);

        hsva.s = touchX / width;
        hsva.v = 1 - touchY / height; // Invert Y so bottom is dark

        updateHex();
    }

    /* ----------------------------
        HUE BAR (Vertical Rainbow)
    ---------------------------- */

    function drawHueBar(args) {
        const canvas: Canvas = args.canvas;
        const width = canvas.getWidth();
        const height = canvas.getHeight();
        const thumbRadius = height / 2 - 4;

        const hueGradient = new LinearGradient(
            0,
            0,
            width,
            0,
            [new Color('#ff0000'), new Color('#ffff00'), new Color('#00ff00'), new Color('#00ffff'), new Color('#0000ff'), new Color('#ff00ff'), new Color('#ff0000')],
            null,
            TileMode.CLAMP
        );

        paint.setShader(hueGradient);
        canvas.drawRoundRect(new RectF(0, 0, width, height), SLIDER_HEIGHT / 2, SLIDER_HEIGHT / 2, paint);

        // Thumb Indicator
        const rawX = (hsva.h / 360) * width;
        paint.setShader(null);

        const thumbX = clamp(rawX, thumbRadius + 4, width - thumbRadius - 4);

        // Inner color dot
        const rgb = hsvToRgb(hsva.h, 1, 1);
        paint.setStyle(Style.FILL);
        paint.setColor(new Color(255, rgb.r, rgb.g, rgb.b));
        canvas.drawCircle(thumbX, height / 2, thumbRadius, paint);

        // Outer white ring
        strokePaint.setColor(new Color('white'));
        canvas.drawCircle(thumbX, height / 2, thumbRadius, strokePaint);
    }

    function onHueBarTouch(args) {
        const canvas = args.object;
        if (__ANDROID__ && args.action !== 'up') {
            args.view?.parent?.nativeViewProtected.requestDisallowInterceptTouchEvent(true);
        }

        const width = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredWidth());
        const touchX = clamp(args.getX(), 0, width);

        hsva.h = (touchX / width) * 360;

        updateHex();
    }

    function drawGrid(args) {
        const canvas: Canvas = args.canvas;
        const width = canvas.getWidth();
        const height = canvas.getHeight();

        const cols = 12;
        const rows = 10;

        const cellW = width / cols;
        const cellH = height / rows;

        let selectedGridIndex = -1;

        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < cols; column++) {
                let rgb;

                // grayscale row
                if (row === 0) {
                    const gray = Math.round(255 - (column / (cols - 1)) * 255);

                    rgb = {
                        r: gray,
                        g: gray,
                        b: gray
                    };
                } else {
                    const hue = (column / cols) * 360;
                    const ratio = row / (rows - 1);
                    const clampedT = Math.min(ratio, 0.92);

                    // dark -> full color
                    if (clampedT <= 0.5) {
                        rgb = hsvToRgb(hue, 1, 0.25 + (clampedT / 0.5) * 0.75);
                    }
                    // full color -> white
                    else {
                        const base = hsvToRgb(hue, 1, 1);

                        const blend = (clampedT - 0.5) / 0.5;

                        rgb = {
                            r: Math.round(base.r + (255 - base.r) * blend),
                            g: Math.round(base.g + (255 - base.g) * blend),
                            b: Math.round(base.b + (255 - base.b) * blend)
                        };
                    }
                }

                paint.setStyle(Style.FILL);
                paint.setColor(new Color(255, rgb.r, rgb.g, rgb.b));
                canvas.drawRect(new RectF(column * cellW, row * cellH, (column + 1) * cellW, (row + 1) * cellH), paint);
                const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
                const isSelected = Math.abs(hsv.h - hsva.h) < 5 && Math.abs(hsv.s - hsva.s) < 0.05 && Math.abs(hsv.v - hsva.v) < 0.05;
                if (isSelected) {
                    selectedGridIndex = row * cols + column;
                }
            }
        }

        if (selectedGridIndex >= 0) {
            const gx = selectedGridIndex % cols;
            const gy = Math.floor(selectedGridIndex / cols);

            strokePaint.setColor(new Color('white'));

            canvas.drawRoundRect(new RectF(gx * cellW, gy * cellH, (gx + 1) * cellW, (gy + 1) * cellH), 4, 4, strokePaint);
        }
    }
    function onGridTouch(args) {
        if (__ANDROID__ && args.action !== 'up') {
            args.view?.parent?.nativeViewProtected.requestDisallowInterceptTouchEvent(true);
        }
        const canvas = args.object;
        const width = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredWidth());
        const height = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredHeight());

        const cols = 12;
        const rows = 10;

        const touchX = clamp(args.getX(), 0, width);
        const touchY = clamp(args.getY(), 0, height);

        const gx = Math.floor((touchX / width) * cols);
        const gy = Math.floor((touchY / height) * rows);

        if (gy === 0) {
            const gray = Math.round(255 - (gx / (cols - 1)) * 255);

            const hsv = rgbToHsv(gray, gray, gray);

            hsva.h = hsv.h;
            hsva.s = hsv.s;
            hsva.v = hsv.v;
        } else {
            hsva.h = (gx / cols) * 360;

            const ratio = gy / (rows - 1);
            const clampedT = Math.min(ratio, 0.92);

            // dark -> full color
            if (clampedT <= 0.5) {
                hsva.s = 1;

                hsva.v = 0.25 + (clampedT / 0.5) * 0.75;
            }
            // full color -> pastel/white
            else {
                hsva.v = 1;

                hsva.s = 1 - (clampedT - 0.5) / 0.5;
            }
        }

        updateHex();
    }

    /* ----------------------------
        RGB SLIDERS (CLAMP FIXED)
    ---------------------------- */

    function drawRgbSlider(args, channel: 'r' | 'g' | 'b') {
        const canvas: Canvas = args.canvas;

        const width = canvas.getWidth();
        const height = canvas.getHeight();
        const thumbRadius = height / 2 - 4;

        const rgb = currentRgb();

        const start = { ...rgb };
        const end = { ...rgb };

        start[channel] = 0;
        end[channel] = 255;

        const gradient = new LinearGradient(0, 0, width, 0, [new Color(255, start.r, start.g, start.b), new Color(255, end.r, end.g, end.b)], null, TileMode.CLAMP);

        paint.setShader(gradient);

        canvas.drawRoundRect(new RectF(0, 0, width, height), SLIDER_HEIGHT / 2, SLIDER_HEIGHT / 2, paint);

        const value = rgb[channel];

        const rawX = (value / 255) * width;

        const thumbX = clamp(rawX, thumbRadius + 4, width - thumbRadius - 4);

        paint.setShader(null);

        paint.setStyle(Style.FILL);
        paint.setColor(new Color(hsvaToHex()));

        canvas.drawCircle(thumbX, height / 2, thumbRadius, paint);

        strokePaint.setColor(new Color('white'));

        canvas.drawCircle(thumbX, height / 2, thumbRadius, strokePaint);
    }

    function setRgb(channel, args) {
        if (__ANDROID__ && args.action !== 'up') {
            args.view?.parent?.nativeViewProtected.requestDisallowInterceptTouchEvent(true);
        }
        const canvas = args.object;
        const width = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredWidth());

        const ratio = clamp(args.getX(), 0, width) / width;

        setRgbChannel(channel, Math.round(ratio * 255));
    }

    function setRgbChannel(channel: 'r' | 'g' | 'b', value: number) {
        const rgb = currentRgb();
        rgb[channel] = value;

        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);

        hsva.h = hsv.h;
        hsva.s = hsv.s;
        hsva.v = hsv.v;

        updateHex();
    }

    function onChannelTextChange(channel: 'r' | 'g' | 'b', event) {
        const value = parseInt(event.value, 10);
        if (isNaN(value) || value === currentRgb()[channel]) {
            return;
        }
        setRgbChannel(channel, clamp(value, 0, 255));
    }

    /* ----------------------------
        ALPHA SLIDER
    ---------------------------- */

    // transparency checkerboard, clipped to the pill shape of the slider
    function drawCheckerboard(canvas: Canvas, width: number, height: number) {
        const cellSize = height / 4;
        const pill = new Path();
        pill.arcTo(new RectF(0, 0, height, height), 90, 180, true);
        pill.arcTo(new RectF(width - height, 0, width, height), 270, 180);
        pill.close();

        canvas.save();
        canvas.clipPath(pill);
        paint.setShader(null);
        paint.setStyle(Style.FILL);
        paint.setColor(CHECKER_LIGHT);
        canvas.drawRect(new RectF(0, 0, width, height), paint);
        paint.setColor(CHECKER_DARK);
        for (let row = 0; row < 4; row++) {
            for (let column = row % 2; column * cellSize < width; column += 2) {
                canvas.drawRect(new RectF(column * cellSize, row * cellSize, (column + 1) * cellSize, (row + 1) * cellSize), paint);
            }
        }
        canvas.restore();
    }

    function drawAlphaSlider(args) {
        const canvas = args.canvas;
        const width = canvas.getWidth();
        const height = canvas.getHeight();
        const thumbRadius = height / 2 - 4;

        const rgb = currentRgb();

        const gradient = new LinearGradient(0, 0, width, 0, [new Color(0, rgb.r, rgb.g, rgb.b), new Color(255, rgb.r, rgb.g, rgb.b)], null, TileMode.CLAMP);

        drawCheckerboard(canvas, width, height);
        paint.setShader(gradient);
        canvas.drawRoundRect(new RectF(0, 0, width, height), SLIDER_HEIGHT / 2, SLIDER_HEIGHT / 2, paint);

        const rawX = hsva.a * width;
        const thumbX = clamp(rawX, thumbRadius + 4, width - thumbRadius - 4);

        paint.setShader(null);

        paint.setStyle(Style.FILL);
        paint.setColor(new Color(hsvaToHex()));

        canvas.drawCircle(thumbX, height / 2, thumbRadius, paint);

        strokePaint.setColor(new Color('white'));

        canvas.drawCircle(thumbX, height / 2, thumbRadius, strokePaint);
    }

    function onAlphaTouch(args) {
        if (__ANDROID__ && args.action !== 'up') {
            args.view?.parent?.nativeViewProtected.requestDisallowInterceptTouchEvent(true);
        }
        const canvas = alphaCanvas.nativeView;
        const width = Utils.layout.toDeviceIndependentPixels(canvas.getMeasuredWidth());

        hsva.a = clamp(args.getX() / width, 0, 1);
        updateHex();
    }

    function saveColor() {
        const hex = currentColor.hex;
        if (!saved.includes(hex)) {
            saved.unshift(hex);
            ApplicationSettings.setString('saved', JSON.stringify(saved));
        }
    }

    function selectColor(value: string) {
        try {
            DEV_LOG && console.log('selectColor', value);
            const newColor = new Color(value);
            currentColor = new Color(255, newColor.r, newColor.g, newColor.b);

            updateFromHex();
        } catch (_) {}
    }

    function onSelectedIndexChanged(event) {
        mode = tabs[event.object.selectedIndex].id;
    }

    function drawSavedColor(args: { canvas: globalThis.Canvas; object: CanvasView }, color: string): void {
        if (!color) {
            return;
        }
        const canvas = args.canvas;
        const width = canvas.getWidth();
        const height = canvas.getHeight();
        paint.setStyle(Style.FILL);

        if (color === 'add') {
            paint.setColor(colorOutlineVariant);
            canvas.drawCircle(width / 2, height / 2, SAVED_THUMB_RADIUS - 5, paint);
            paint.setColor(colorOnSurfaceVariant);
            paint.setTextAlign(Align.CENTER);
            const fontSize = SAVED_THUMB_RADIUS * 1.4;
            paint.setTextSize(fontSize);
            canvas.drawText('+', width / 2, height / 2 + fontSize / 2.8, paint);
        } else {
            paint.setColor(color);

            if (new Color(color).hex === currentColor.hex) {
                strokePaint.setColor(color);
                canvas.drawCircle(width / 2, height / 2, SAVED_THUMB_RADIUS - 9, paint);
                canvas.drawCircle(width / 2, height / 2, SAVED_THUMB_RADIUS - 5, strokePaint);
            } else {
                canvas.drawCircle(width / 2, height / 2, SAVED_THUMB_RADIUS - 5, paint);
            }
        }
    }

    function onDrawSavedColorTapped(event: TapGestureEventData, color: string): any {
        if (color === 'add') {
            saved.push(currentColor.hex);
            ApplicationSettings.setString(SETTINGS_COLORS_SAVED, JSON.stringify(saved));
            colorsPager?.nativeView.refresh();
        } else {
            selectColor(color);
            // For now we only refresh to redraw selected color  on select from saved
            colorsPager?.nativeView.refresh();
        }
    }
</script>

<!-- <page actionBarHidden={true}> -->
<gesturerootview rows="auto,*" {...rest}>
    <!-- <CActionBar title="Color Picker">
        <mdbutton class="actionBarButton" text="mdi-eyedropper-variant" variant="text" on:tap={startScreenPicker} />
    </CActionBar> -->
    <gridlayout padding="16 {HORIZONTAL_PADDING} 16 {HORIZONTAL_PADDING}" row={1} rows="auto,*, auto, auto, auto, auto">
        <!-- <gridlayout backgroundColor={hsvaToHex()} borderRadius="18" height="90" /> -->

        <segmentedbar horizontalAlignment="center" marginBottom={16} selectedIndex={tabs.findIndex((tab) => tab.id === mode)} onselectedIndexChanged={onSelectedIndexChanged}>
            {#each tabs as tab (tab.id)}
                <segmentedbaritem title={tab.title} variant="outline" />
            {/each}
        </segmentedbar>

        <gridlayout row="1">
            {#if mode === 'grid'}
                <canvasview bind:this={gridCanvas} borderRadius={10} ondraw={drawGrid} ontouch={onGridTouch} />
            {/if}
            {#if mode === 'spectrum'}
                <canvasview bind:this={spectrumCanvas} borderRadius={10} ondraw={drawSpectrum} ontouch={onSpectrumTouch} />
            {/if}
            {#if mode === 'hue'}
                <gridlayout rows="*,auto,auto">
                    <canvasview bind:this={hvSquare} borderRadius={10} ondraw={drawSvSquare} ontouch={onSvSquareTouch} />
                    <label {...headerProps} row={1} text={lu('hue')} />
                    <canvasview bind:this={hueBarCanvas} height={SLIDER_HEIGHT} row={2} ondraw={drawHueBar} ontouch={onHueBarTouch} />
                </gridlayout>
            {/if}
            {#if mode === 'sliders'}
                <stacklayout verticalAlignment="top">
                    <label {...headerProps} text={lu('red')} />
                    <gridlayout columns="*,auto" rows="auto">
                        <canvasview bind:this={redCanvas} height={SLIDER_HEIGHT} ondraw={(event) => drawRgbSlider(event, 'r')} ontouch={(event) => setRgb('r', event)} />
                        <textfield
                            col={1}
                            keyboardType="number"
                            marginLeft={10}
                            maxLength={3}
                            padding="4"
                            text={channelValues.r.toString()}
                            textAlignment="right"
                            variant="outline"
                            verticalAlignment="center"
                            verticalTextAlignment="middle"
                            width={56}
                            ontextChange={(event) => onChannelTextChange('r', event)} />
                    </gridlayout>
                    <label {...headerProps} text={lu('green')} />
                    <gridlayout columns="*,auto" rows="auto">
                        <canvasview bind:this={greenCanvas} height={SLIDER_HEIGHT} ondraw={(event) => drawRgbSlider(event, 'g')} ontouch={(event) => setRgb('g', event)} />
                        <textfield
                            col={1}
                            keyboardType="number"
                            marginLeft={10}
                            maxLength={3}
                            padding="4"
                            text={channelValues.g.toString()}
                            textAlignment="right"
                            variant="outline"
                            verticalAlignment="center"
                            verticalTextAlignment="middle"
                            width={56}
                            ontextChange={(event) => onChannelTextChange('g', event)} />
                    </gridlayout>
                    <label {...headerProps} text={lu('blue')} />
                    <gridlayout columns="*,auto" rows="auto">
                        <canvasview bind:this={blueCanvas} height={SLIDER_HEIGHT} ondraw={(event) => drawRgbSlider(event, 'b')} ontouch={(event) => setRgb('b', event)} />
                        <textfield
                            col={1}
                            keyboardType="number"
                            marginLeft={10}
                            maxLength={3}
                            padding="4"
                            text={channelValues.b.toString()}
                            textAlignment="right"
                            variant="outline"
                            verticalAlignment="center"
                            verticalTextAlignment="middle"
                            width={56}
                            ontextChange={(event) => onChannelTextChange('b', event)} />
                    </gridlayout>
                </stacklayout>
            {/if}
        </gridlayout>

        <stacklayout row={2} visibility={alphaSupport ? 'visible' : 'collapse'}>
            <label {...headerProps} text={lu('opacity')} />
            <canvasview bind:this={alphaCanvas} height={SLIDER_HEIGHT} ondraw={drawAlphaSlider} ontouch={onAlphaTouch} />
        </stacklayout>

        <gridlayout columns="auto,*" marginBottom={10} marginTop={10} row={4} rows="*,auto">
            <gridlayout backgroundColor={hsvaToHex(hsva)} borderRadius={8} height={MAIN_COLOR_SIZE} width={MAIN_COLOR_SIZE} />
            <pager bind:this={colorsPager} col={1} items={pagedSavedColors} marginLeft={10} selectedIndex={0}>
                <Template>
                    {#snippet children({ item }: { item: string[] })}
                    <wraplayout height="100%" width="100%">
                        {#each { length: savedPerPage } as _, index (index)}
                            <canvasview
                                height={SAVED_THUMB_RADIUS * 2}
                                visibility={item[index] ? 'visible' : 'collapse'}
                                width={SAVED_THUMB_RADIUS * 2}
                                ondraw={(event) => drawSavedColor(event, item[index])}
                                ontap={(event) => onDrawSavedColorTapped(event, item[index])} />
                        {/each}
                    </wraplayout>
                    {/snippet}
                </Template>
            </pager>
            <!-- <pagerindicator
                col={1}
                color={colorSurfaceContainerHigh}
                horizontalAlignment="center"
                marginBottom={5}
                pagerViewId="pager"
                row={1}
                selectedColor={colorOnSurfaceVariant}
                type="worm"
                verticalAlignment="bottom" /> -->
        </gridlayout>
        <stacklayout row={5}>
            <gridlayout columns="*,auto">
                <textfield error={hexInvalid ? lc('invalid_color') : null} hint={lc('color_hex_hint')} text={hexText} variant="outline" ontextChange={onHexChange} />

                <mdbutton col={1} text={lc('select')} verticalAlignment="center" ontap={() => closeBottomSheet(currentColor)} />
            </gridlayout>
        </stacklayout>
    </gridlayout>
</gesturerootview>
<!-- </page> -->
