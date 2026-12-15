import { startI18n } from "../i18n";
import { startChrome } from "./chrome";
import { startLensHero } from "./lens-hero";
import { startShelf } from "./shelf";
import { applyTuneCss, loadTune } from "./visual-tune";

export function boot(): void {
    loadTune();
    applyTuneCss();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const i18n = startI18n();
    startChrome(reducedMotion, i18n);
    startLensHero(reducedMotion);
    startShelf(reducedMotion, i18n);
    if (import.meta.env.DEV) {
        void import("./visual-debug").then((m) => m.startVisualDebug());
    }
}
