// @ts-nocheck
import { mountLensScene } from "../lens/mount.js";
import { scrollHeight } from "./stage";

const CURSOR_HOT = { x: 0, y: 0 };

export function startLensHero(reducedMotion: boolean): void {
    const scrollSection = document.querySelector(".lens-hero-scroll");
    const host = document.getElementById("lens-hero");
    const app = document.getElementById("lens-app");
    const cursor = document.getElementById("lens-cursor");
    const glass = document.getElementById("lens-glass");
    if (!(host instanceof HTMLElement) || !(app instanceof HTMLElement)) {
        return;
    }
    if (host.dataset.lensMounted === "1") {
        return;
    }
    host.dataset.lensMounted = "1";

    if (cursor) {
        let overHero = false;
        const move = (event: PointerEvent) => {
            if (!overHero) return;
            cursor.style.transform = `translate(${event.clientX - CURSOR_HOT.x}px, ${event.clientY - CURSOR_HOT.y}px)`;
        };
        const hide = () => {
            overHero = false;
            cursor.style.transform = "translate(-80px, -80px)";
        };
        host.addEventListener(
            "pointerenter",
            () => {
                overHero = true;
            },
            { passive: true },
        );
        host.addEventListener("pointerleave", hide);
        window.addEventListener("pointermove", move, { passive: true });
        document.documentElement.addEventListener("pointerleave", hide);
    }

    const applyScrollTrackHeight = () => {
        if (!(scrollSection instanceof HTMLElement)) {
            return;
        }
        const view = window.innerHeight;
        scrollSection.style.height = `${scrollHeight(view, reducedMotion)}px`;
    };
    applyScrollTrackHeight();
    window.addEventListener("resize", applyScrollTrackHeight, { passive: true });

    host.classList.add("is-active");
    void mountLensScene({
        app,
        host,
        cursor,
        glass,
        reducedMotion,
        onScrollTrackResize: applyScrollTrackHeight,
    }).then((scene) => {
        if (scene?.scrollDrive) {
            applyScrollTrackHeight();
            scene.scrollDrive.refresh();
        }
    });

    const idleHint = document.getElementById("lens-idle-hint");
    if (idleHint) {
        const idleMs = 2200;
        let idleTimer = 0;
        let dragging = false;
        const heroInView = () => {
            const rect = host.getBoundingClientRect();
            return rect.bottom > 64 && rect.top < window.innerHeight - 32;
        };
        const hideHint = () => idleHint.classList.remove("is-hinting");
        const armHint = () => {
            window.clearTimeout(idleTimer);
            hideHint();
            idleTimer = window.setTimeout(() => {
                if (!dragging && heroInView()) idleHint.classList.add("is-hinting");
            }, idleMs);
        };
        window.addEventListener("scroll", armHint, { passive: true });
        host.addEventListener("pointerdown", (event) => {
            if (event.button !== 0 && event.button !== 2) return;
            dragging = true;
            hideHint();
            window.clearTimeout(idleTimer);
        });
        const endDrag = () => {
            if (!dragging) return;
            dragging = false;
            armHint();
        };
        window.addEventListener("pointerup", endDrag);
        window.addEventListener("pointercancel", endDrag);
        armHint();
    }
}