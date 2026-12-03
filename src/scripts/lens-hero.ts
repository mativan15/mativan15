// @ts-nocheck
import { mountLensScene } from "../lens/mount.js";

const HINT =
    "Move the pointer and the code wall tears like a bad television signal, strongest beside the cursor, then it settles. Drag empty space to look around. Right-drag moves the view, the scroll wheel zooms. Drag the glass lens or the name to move it, hold Alt to push it nearer or farther, arrow keys nudge the lens, Z and X spin it, C and V tilt it. The small dot is the lamp, not the lens: drag it to aim the rays, hold Shift to slide the bundle, I and K tilt the rays, J and L turn them, U and O slide them. W A S D and Q E move the camera.";

const CURSOR_HOT = { x: 0, y: 0 };

export function startLensHero(_reducedMotion: boolean): void {
    const host = document.getElementById("lens-hero");
    const app = document.getElementById("lens-app");
    const cursor = document.getElementById("lens-cursor");
    const glass = document.getElementById("lens-glass");
    const hint = document.getElementById("lens-hint");
    if (!(host instanceof HTMLElement) || !(app instanceof HTMLElement)) {
        return;
    }

    if (hint) {
        hint.textContent = HINT;
    }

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

    host.classList.add("is-active");
    mountLensScene({
        app,
        host,
        cursor,
        glass,
        hint,
    });
}