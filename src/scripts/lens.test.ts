import { describe, expect, it } from "vitest";
import { transmit } from "./optics";
import { heroScrollProgress } from "../lens/scroll-drive.js";
import { APEX_T, lerpScalar } from "../lens/scroll-story-math.js";
import { HERO_SCROLL_MULTIPLIER, lampSideways, lensFrame, lensYaw, nameClearance, preferredDiameter, scrollHeight } from "./stage";

describe("lens placement", () => {
    it("keeps a wide lens on the right when the name leaves room", () => {
        const frame = lensFrame({
            width: 1000,
            height: 800,
            nameRight: 300,
            progress: 0,
            reducedMotion: false,
            header: 76
        });
        expect(preferredDiameter(1000, 800)).toBe(544);
        expect(frame.diameter).toBe(544);
        expect(frame.x).toBe(708);
        expect(frame.y).toBe(664);
    });

    it("shrinks the lens so its left edge stays a proportion past the name", () => {
        const frame = lensFrame({
            width: 400,
            height: 800,
            nameRight: 200,
            progress: 0,
            reducedMotion: false,
            header: 76
        });
        expect(frame.diameter).toBe(174);
        expect(frame.x - frame.diameter / 2).toBeCloseTo(218, 5);
        expect(frame.x + frame.diameter / 2).toBeCloseTo(400 - 400 * 0.02, 5);
    });

    it("ends with the center on the top edge, and parks lower when motion is reduced", () => {
        const shared = {
            width: 1000,
            height: 800,
            nameRight: 300,
            progress: 1,
            header: 76
        };
        expect(lensFrame({ ...shared, reducedMotion: false }).y).toBe(0);
        expect(lensFrame({ ...shared, reducedMotion: true }).y).toBe(362);
    });

    it("uses the saved name edge only after the name has a real width", () => {
        expect(nameClearance(1000, 10, 2)).toBe(360);
        expect(nameClearance(1000, 10, 3)).toBe(10);
    });

    it("extends the hero track unless reduced motion is on", () => {
        expect(scrollHeight(800, false)).toBe(Math.round(800 * HERO_SCROLL_MULTIPLIER));
        expect(scrollHeight(800, true)).toBe(800);
        expect(scrollHeight(777, false)).toBe(Math.round(777 * HERO_SCROLL_MULTIPLIER));
    });
});

describe("lamp sideways along the scroll", () => {
    it("starts negative, hits 2.45 at the name, then keeps the same direction", () => {
        const start = -1;
        const atName = 2.45;
        const cross = 0.4;
        expect(lampSideways(0, cross, start, atName, 1)).toBe(start);
        expect(lampSideways(cross, cross, start, atName, 1)).toBeCloseTo(atName);
        const slope = (atName - start) / cross;
        expect(lampSideways(0.2, cross, start, atName, 1)).toBeCloseTo(start + slope * 0.2);
        expect(lampSideways(0.7, cross, start, atName, 1)).toBeCloseTo(start + slope * 0.7);
        expect(lampSideways(0.7, cross, start, atName, 1)).toBeGreaterThan(atName);
        expect(lampSideways(0.7, cross, start, atName, 0)).toBeCloseTo(atName);
    });
});

describe("lens turn along the scroll", () => {
    it("starts facing you, shows the edge at the name, and faces you again at the end", () => {
        expect(lensYaw(0, 0.7, 0, 90, 180)).toBe(0);
        expect(lensYaw(0.7, 0.7, 0, 90, 180)).toBeCloseTo(90);
        expect(lensYaw(1, 0.7, 0, 90, 180)).toBeCloseTo(180);
        expect(lensYaw(0.35, 0.7, 0, 90, 180)).toBeGreaterThan(0);
        expect(lensYaw(0.35, 0.7, 0, 90, 180)).toBeLessThan(90);
        expect(lensYaw(0.85, 0.7, 0, 90, 180)).toBeGreaterThan(90);
        expect(lensYaw(0.85, 0.7, 0, 90, 180)).toBeLessThan(180);
    });
});

describe("refraction", () => {
    it("carries a straight ray through the sphere and out the far side", () => {
        const hit = transmit([40, 0, 0], [-1, 0, 0], [0, 0, 0], 10);
        expect(hit).not.toBeNull();
        expect(hit?.entry[0]).toBeCloseTo(10, 5);
        expect(hit?.exitPoint[0]).toBeCloseTo(-9, 5);
        expect(hit?.outgoing[0]).toBeCloseTo(-1, 5);
        expect(hit?.outgoing[1]).toBeCloseTo(0, 5);
    });

    it("ignores a ray that misses the sphere", () => {
        expect(transmit([40, 30, 0], [-1, 0, 0], [0, 0, 0], 10)).toBeNull();
    });
});

describe("hero scroll story math", () => {
    it("hits start, apex, and end keyframes", () => {
        expect(lerpScalar(0, 10, 20, 0)).toBe(0);
        expect(lerpScalar(0, 10, 20, APEX_T)).toBe(10);
        expect(lerpScalar(0, 10, 20, 1)).toBe(20);
    });
});

describe("hero scroll drive", () => {
    it("maps scroll through a tall section to 0..1", () => {
        const height = 2400;
        const view = 800;
        expect(heroScrollProgress(0, 0, height, view)).toBe(0);
        expect(heroScrollProgress(1600, 0, height, view)).toBe(1);
        expect(heroScrollProgress(800, 0, height, view)).toBe(0.5);
    });

    it("clamps before and after the section track", () => {
        expect(heroScrollProgress(-100, 0, 1000, 800)).toBe(0);
        expect(heroScrollProgress(9000, 0, 1000, 800)).toBe(1);
    });
});
