import { afterEach, describe, expect, it } from "vitest";
import { exportTuneText, isTuneDefault, n, resetTune, setTune, tuneChanges } from "./visual-tune";

afterEach(() => {
    resetTune();
});

describe("visual tune", () => {
    it("starts on the values the page already uses", () => {
        expect(n("glyph.alpha")).toBe(1);
        expect(n("shelf.idle")).toBe(0.135);
        expect(n("shelf.cruise")).toBe(1.092);
        expect(n("shade.tightEdge")).toBe(0.92);
        expect(tuneChanges()).toEqual([]);
    });

    it("exports only the controls that moved, then restores the original look", () => {
        setTune("glyph.alpha", 0.9);
        setTune("shelf.idle", 0.135);
        const text = exportTuneText();
        expect(text).toContain("glyph.alpha: 1 -> 0.9");
        expect(text).not.toContain("shelf.idle:");
        expect(isTuneDefault("shelf.idle")).toBe(true);
        resetTune();
        expect(n("glyph.alpha")).toBe(1);
        expect(tuneChanges()).toEqual([]);
    });
});