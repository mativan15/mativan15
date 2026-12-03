// @ts-nocheck
import { c, flag, n, onTune } from "./visual-tune";

interface GlyphItem {
    nx: number;
    ny: number;
    glyph: string;
    glyphIndex: number;
    sizeIndex: number;
    amber: boolean;
    size: number;
    alpha: number;
}

export function startIntro(reducedMotion: boolean): void {
    const pinEl = document.getElementById("canopy-pin");
    const canvasEl = document.getElementById("canopy-field");
    const scrollEl = document.querySelector(".canopy-scroll");
    if (!(pinEl instanceof HTMLElement) || !(canvasEl instanceof HTMLCanvasElement) || !(scrollEl instanceof HTMLElement)) {
        return;
    }
    const pin = pinEl;
    const canvas = canvasEl;
    const scrollScene = scrollEl;

    const glyphSet = ["{", "}", "(", ")", ";", "->", "=>", "0x", "[", "]", "fn", "#", "&", "*", "/", "="];
    const ctx = canvas.getContext("2d");
    const mouse = { x: -9999, y: -9999, on: false, vx: 0, vy: 0 };
    const GLYPH_SIZE_COUNT = 31;
    let glyphs: GlyphItem[] = [];
    let glyphAtlas: { sheet: HTMLCanvasElement; cell: number; dpr: number } | null = null;

    const glyphSizeIndex = (size) => {
        const snapped = Number(size.toFixed(1));
        return Math.max(0, Math.min(GLYPH_SIZE_COUNT - 1, Math.round(snapped * 10) - 80));
    };

    const buildGlyphAtlas = (dpr) => {
        const safeDpr = Math.min(dpr || 1, 2);
        if (glyphAtlas && glyphAtlas.dpr === safeDpr) {
            return;
        }
        const probe = document.createElement("canvas").getContext("2d");
        if (!probe) {
            glyphAtlas = null;
            return;
        }
        probe.font = "11.0px ui-monospace, SFMono-Regular, Menlo, monospace";
        let ink = 16;
        glyphSet.forEach((glyph) => {
            const metrics = probe.measureText(glyph);
            const width = metrics.width || 16;
            const height = (metrics.actualBoundingBoxAscent || 11) + (metrics.actualBoundingBoxDescent || 4);
            ink = Math.max(ink, width, height);
        });
        const cell = Math.ceil(ink + 8);
        const cols = glyphSet.length * 2;
        const rows = GLYPH_SIZE_COUNT;
        const sheet = document.createElement("canvas");
        sheet.width = Math.ceil(cols * cell * safeDpr);
        sheet.height = Math.ceil(rows * cell * safeDpr);
        const actx = sheet.getContext("2d");
        if (!actx || sheet.width > 4096 || sheet.height > 4096 || sheet.width < 2 || sheet.height < 2) {
            glyphAtlas = null;
            return;
        }
        actx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
        actx.clearRect(0, 0, cols * cell, rows * cell);
        actx.textAlign = "center";
        actx.textBaseline = "middle";
        const colors = [c("glyph.paper"), c("glyph.amber")];
        for (let colorIndex = 0; colorIndex < colors.length; colorIndex += 1) {
            actx.fillStyle = colors[colorIndex];
            for (let sizeIndex = 0; sizeIndex < GLYPH_SIZE_COUNT; sizeIndex += 1) {
                const label = (8 + sizeIndex * 0.1).toFixed(1);
                actx.font = label + "px ui-monospace, SFMono-Regular, Menlo, monospace";
                const rowTop = sizeIndex * cell;
                for (let glyphIndex = 0; glyphIndex < glyphSet.length; glyphIndex += 1) {
                    const colLeft = (colorIndex * glyphSet.length + glyphIndex) * cell;
                    actx.fillText(glyphSet[glyphIndex], colLeft + cell / 2, rowTop + cell / 2);
                }
            }
        }
        glyphAtlas = { sheet, cell, dpr: safeDpr };
    };

    const random = (seed) => {
        let state = seed >>> 0;
        return () => {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = Math.imul(state ^ (state >>> 15), state | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    };

    const buildGlyphs = () => {
        const next = random(20261006);
        const phone = window.matchMedia("(max-width: 720px)").matches;
        const width = Math.max(pin.clientWidth || window.innerWidth || 800, 320);
        const height = Math.max(pin.clientHeight || window.innerHeight || 800, 320);
        const marginX = 170 / width;
        const marginY = 170 / height;
        const count = phone ? n("glyph.countPhone") : n("glyph.count");
        glyphs = [];
        for (let i = 0; i < count; i += 1) {
            const size = n("glyph.sizeMin") + next() * n("glyph.sizeSpan");
            glyphs.push({
                nx: -marginX + next() * (1 + marginX * 2),
                ny: -marginY + next() * (1 + marginY * 2),
                glyph: glyphSet[i % glyphSet.length],
                glyphIndex: i % glyphSet.length,
                sizeIndex: glyphSizeIndex(size),
                amber: i % 5 === 0,
                size,
                alpha: 0.45 + next() * 0.4
            });
        }
    };

    const fitCanvas = () => {
        if (!ctx) {
            return { w: 0, h: 0 };
        }
        const width = pin.clientWidth;
        const height = pin.clientHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(width * dpr));
        canvas.height = Math.max(1, Math.round(height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.imageSmoothingEnabled = true;
        if ("imageSmoothingQuality" in ctx) {
            ctx.imageSmoothingQuality = "high";
        }
        buildGlyphAtlas(dpr);
        return { w: width, h: height };
    };

    let stagedHeight = 0;

    const stageSize = () => {
        const height = Math.max(320, window.innerHeight || pin.clientHeight || 800);
        if (height !== stagedHeight) {
            stagedHeight = height;
            pin.style.height = height + "px";
            scrollScene.style.height = height + "px";
        }
        const width = Math.max(280, Math.min(pin.clientWidth || window.innerWidth || 800, window.innerWidth || 800));
        return { width, height };
    };

    const WATER_COLS = 48;
    const WATER_ROWS = 30;
    let water: { width: number; height: number; ox: Float32Array; oy: Float32Array; vx: Float32Array; vy: Float32Array; nvx: Float32Array; nvy: Float32Array } | null = null;

    const ensureWater = (width, height) => {
        if (water && water.width === width && water.height === height) {
            return;
        }
        const count = WATER_COLS * WATER_ROWS;
        water = {
            width,
            height,
            ox: new Float32Array(count),
            oy: new Float32Array(count),
            vx: new Float32Array(count),
            vy: new Float32Array(count),
            nvx: new Float32Array(count),
            nvy: new Float32Array(count)
        };
    };

    const swellAt = (x, y, time) => {
        const along = x * 0.011 + time * 1.85;
        const across = y * 0.0095 - time * 1.55;
        const cross = x * 0.0062 + y * 0.0071 + time * 1.25;
        const ripple = x * 0.021 - y * 0.018 + time * 2.6;
        return {
            x: Math.cos(along) * 3.2 + Math.sin(cross) * 1.8 + Math.sin(ripple) * 1.1,
            y: Math.sin(across) * 2.8 + Math.cos(cross) * 1.6 + Math.cos(ripple) * 0.9
        };
    };

    const sampleWater = (x, y, width, height) => {
        const gx = Math.max(0, Math.min(WATER_COLS - 1.001, (x / Math.max(width, 1)) * (WATER_COLS - 1)));
        const gy = Math.max(0, Math.min(WATER_ROWS - 1.001, (y / Math.max(height, 1)) * (WATER_ROWS - 1)));
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const tx = gx - x0;
        const ty = gy - y0;
        const i = y0 * WATER_COLS + x0;
        const { ox, oy } = water!;
        return {
            x: ox[i] * (1 - tx) * (1 - ty) + ox[i + 1] * tx * (1 - ty) + ox[i + WATER_COLS] * (1 - tx) * ty + ox[i + WATER_COLS + 1] * tx * ty,
            y: oy[i] * (1 - tx) * (1 - ty) + oy[i + 1] * tx * (1 - ty) + oy[i + WATER_COLS] * (1 - tx) * ty + oy[i + WATER_COLS + 1] * tx * ty
        };
    };

    const stepWater = (width, height, pointerX, pointerY) => {
        ensureWater(width, height);
        const { ox, oy, vx, vy, nvx, nvy } = water!;
        const sigma = Math.max(58, Math.min(92, width * 0.062));
        const sigma2 = sigma * sigma * 2;
        const reach2 = (sigma * 2.15) * (sigma * 2.15);
        const handX = mouse.vx;
        const handY = mouse.vy;
        const moving = Math.min(Math.hypot(handX, handY), 16);
        if (mouse.on || handX || handY) {
            for (let row = 0; row < WATER_ROWS; row += 1) {
                const py = (row / (WATER_ROWS - 1)) * height;
                const dy = py - pointerY;
                if (dy * dy > reach2) {
                    continue;
                }
                for (let col = 0; col < WATER_COLS; col += 1) {
                    const px = (col / (WATER_COLS - 1)) * width;
                    const dx = px - pointerX;
                    const dist2 = dx * dx + dy * dy;
                    if (dist2 > reach2) {
                        continue;
                    }
                    const fall = Math.exp(-dist2 / sigma2);
                    const index = row * WATER_COLS + col;
                    vx[index] += handX * fall * n("glyph.waterPush");
                    vy[index] += handY * fall * n("glyph.waterPush");
                    if (mouse.on) {
                        const dist = Math.sqrt(dist2) || 1;
                        const shove = fall * (0.22 + moving * 0.03);
                        vx[index] += (dx / dist) * shove;
                        vy[index] += (dy / dist) * shove;
                    }
                }
            }
        }
        mouse.vx = 0;
        mouse.vy = 0;

        for (let index = 0; index < vx.length; index += 1) {
            vx[index] *= n("glyph.waterDamp");
            vy[index] *= n("glyph.waterDamp");
            ox[index] += vx[index];
            oy[index] += vy[index];
        }

        for (let row = 0; row < WATER_ROWS; row += 1) {
            for (let col = 0; col < WATER_COLS; col += 1) {
                const index = row * WATER_COLS + col;
                let sx = ox[index] * 0.64;
                let sy = oy[index] * 0.64;
                const bleed = 0.09;
                const share = (source) => {
                    sx += ox[source] * bleed;
                    sy += oy[source] * bleed;
                };
                share(col > 0 ? index - 1 : index);
                share(col < WATER_COLS - 1 ? index + 1 : index);
                share(row > 0 ? index - WATER_COLS : index);
                share(row < WATER_ROWS - 1 ? index + WATER_COLS : index);
                nvx[index] = sx;
                nvy[index] = sy;
            }
        }

        for (let index = 0; index < ox.length; index += 1) {
            ox[index] = nvx[index] * 0.82;
            oy[index] = nvy[index] * 0.82;
        }
    };

    const paintScene = () => {
        stageSize();
        const pinRect = pin.getBoundingClientRect();

        if (ctx && pin.clientWidth > 2 && pin.clientHeight > 2) {
            const width = pin.clientWidth;
            const height = pin.clientHeight;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
                fitCanvas();
            }
            const localX = mouse.x - pinRect.left;
            const localY = mouse.y - pinRect.top;
            const time = reducedMotion ? 0 : performance.now() * 0.001 * n("glyph.speed");
            if (!reducedMotion) {
                stepWater(width, height, localX, localY);
            }

            if (!glyphAtlas || glyphAtlas.dpr !== dpr) {
                buildGlyphAtlas(dpr);
            }
            const atlas = glyphAtlas;

            ctx.clearRect(0, 0, width, height);
            for (const item of glyphs) {
                const homeX = item.nx * width;
                const homeY = item.ny * height;
                let x = homeX;
                let y = homeY;
                const alpha = (item.amber ? Math.min(1, item.alpha + 0.12) : item.alpha) * n("glyph.alpha");

                if (reducedMotion) {
                    if (mouse.on) {
                        const dx = x - localX;
                        const dy = y - localY;
                        const distance = Math.hypot(dx, dy) || 0.001;
                        const reach = n("glyph.pushRadius");
                        if (distance < reach) {
                            const force = (reach - distance) / reach;
                            const push = n("glyph.push");
                            x += (dx / distance) * force * push;
                            y += (dy / distance) * force * push;
                        }
                    }
                } else {
                    const drift = flag("glyph.pause") ? { x: 0, y: 0 } : swellAt(homeX, homeY, time);
                    const carried = sampleWater(homeX, homeY, width, height);
                    const distanceScale = n("glyph.drift");
                    x += drift.x * distanceScale + carried.x;
                    y += drift.y * distanceScale + carried.y;
                }

                if (x < -24 || y < -24 || x > width + 24 || y > height + 24) {
                    continue;
                }

                ctx.globalAlpha = alpha;
                if (atlas) {
                    const src = atlas.cell * atlas.dpr;
                    const col = (item.amber ? glyphSet.length : 0) + item.glyphIndex;
                    const row = item.sizeIndex;
                    ctx.drawImage(
                        atlas.sheet,
                        col * src,
                        row * src,
                        src,
                        src,
                        x - atlas.cell / 2,
                        y - atlas.cell / 2,
                        atlas.cell,
                        atlas.cell
                    );
                } else {
                    ctx.fillStyle = item.amber ? c("glyph.amber") : c("glyph.paper");
                    ctx.font = item.size.toFixed(1) + "px ui-monospace, SFMono-Regular, Menlo, monospace";
                    ctx.fillText(item.glyph, x, y);
                }
            }
            ctx.globalAlpha = 1;
        }
    };

    const heroInView = () => {
        const rect = scrollScene.getBoundingClientRect();
        const viewH = window.innerHeight || document.documentElement.clientHeight || 0;
        return rect.bottom > 0 && rect.top < viewH;
    };

    let heroVisible = heroInView();
    let loopScheduled = false;

    const frame = () => {
        loopScheduled = false;
        const ready = pin.clientWidth > 2 && pin.clientHeight > 2;
        const canRun = heroVisible && !document.hidden;
        if (canRun && ready) {
            paintScene();
        }
        if (reducedMotion) {
            if (canRun && !ready) {
                loopScheduled = true;
                requestAnimationFrame(frame);
            }
            return;
        }
        if (canRun) {
            loopScheduled = true;
            requestAnimationFrame(frame);
        }
    };

    const schedule = () => {
        if (loopScheduled || document.hidden || !heroVisible) {
            return;
        }
        loopScheduled = true;
        requestAnimationFrame(frame);
    };

    if ("IntersectionObserver" in window) {
        const heroObserver = new IntersectionObserver((entries) => {
            heroVisible = entries.some((entry) => entry.isIntersecting);
            if (heroVisible) {
                schedule();
            }
        });
        heroObserver.observe(scrollScene);
    }

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
            schedule();
        }
    });

    pin.addEventListener("pointermove", (event) => {
        if (mouse.on) {
            mouse.vx += event.clientX - mouse.x;
            mouse.vy += event.clientY - mouse.y;
        }
        mouse.x = event.clientX;
        mouse.y = event.clientY;
        mouse.on = true;
        if (reducedMotion) {
            paintScene();
        }
    });

    pin.addEventListener("pointerleave", () => {
        mouse.on = false;
        if (reducedMotion) {
            paintScene();
        }
    });

    window.addEventListener("resize", () => {
        buildGlyphs();
        fitCanvas();
        stagedHeight = 0;
        heroVisible = heroInView();
        if (heroVisible && !document.hidden) {
            paintScene();
            schedule();
        }
    });

    if (document.fonts) {
        document.fonts.ready.then(() => {
            if (heroVisible && !document.hidden) {
                paintScene();
            }
        });
    }

    let glyphKey = "";
    onTune(() => {
        const nextKey = [
            n("glyph.count"),
            n("glyph.countPhone"),
            n("glyph.sizeMin"),
            n("glyph.sizeSpan"),
            c("glyph.paper"),
            c("glyph.amber")
        ].join("|");
        if (nextKey !== glyphKey) {
            glyphKey = nextKey;
            glyphAtlas = null;
            buildGlyphs();
        }
        stagedHeight = 0;
        schedule();
    });

    buildGlyphs();
    fitCanvas();
    schedule();
}