import type { SiteI18n } from "../i18n";

export function startChrome(reducedMotion: boolean, i18n: SiteI18n): void {
    const header = document.querySelector("[data-header]");
    const navToggle = document.querySelector("[data-nav-toggle]");
    const navMenu = document.querySelector("[data-nav-menu]");
    const yearTarget = document.querySelector("[data-year]");
    const sections = document.querySelectorAll("section[id]");
    const navLinks = document.querySelectorAll(".nav-links a");
    const revealItems = document.querySelectorAll(".reveal");
    const interactiveCards = document.querySelectorAll(".project-card, .portrait-card");

    if (yearTarget) {
        yearTarget.textContent = String(new Date().getFullYear());
    }

    if (header instanceof HTMLElement) {
        const updateHeader = () => {
            header.classList.toggle("is-scrolled", window.scrollY > 8);
        };

        updateHeader();
        window.addEventListener("scroll", updateHeader, { passive: true });
    }

    if (navToggle instanceof HTMLButtonElement && navMenu instanceof HTMLElement) {
        const setNavLabel = (isOpen: boolean) => {
            const label = navToggle.querySelector(".sr-only");
            if (label) {
                label.textContent = i18n.t(isOpen ? "nav.close" : "nav.open");
            }
        };

        navToggle.addEventListener("click", () => {
            const isOpen = navMenu.classList.toggle("is-open");
            navToggle.setAttribute("aria-expanded", String(isOpen));
            setNavLabel(isOpen);
        });

        navMenu.addEventListener("click", (event) => {
            if (event.target instanceof HTMLAnchorElement) {
                navMenu.classList.remove("is-open");
                navToggle.setAttribute("aria-expanded", "false");
                setNavLabel(false);
            }
        });
    }

    document.addEventListener("click", (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        const targetNode = event.target;
        if (!(targetNode instanceof Element)) {
            return;
        }
        const link = targetNode.closest("a[href^='#']");
        if (!(link instanceof HTMLAnchorElement) || link.target) {
            return;
        }
        const id = decodeURIComponent(link.hash.slice(1));
        if (!id) {
            return;
        }
        const destination = document.getElementById(id);
        if (!destination) {
            return;
        }
        event.preventDefault();
        destination.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
        history.pushState(null, "", `#${id}`);
    });

    if ("IntersectionObserver" in window) {
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.15 });

        revealItems.forEach((item) => revealObserver.observe(item));

        const sectionObserver = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) {
                    return;
                }

                navLinks.forEach((link) => {
                    link.classList.toggle("is-active", link.getAttribute("href") === `#${entry.target.id}`);
                });
            });
        }, { rootMargin: "-35% 0px -55% 0px" });

        sections.forEach((section) => sectionObserver.observe(section));
    } else {
        revealItems.forEach((item) => item.classList.add("is-visible"));
    }

    if (!reducedMotion) {
        interactiveCards.forEach((card) => {
            if (!(card instanceof HTMLElement)) {
                return;
            }
            card.addEventListener("pointermove", (event) => {
                const rect = card.getBoundingClientRect();
                const x = event.clientX - rect.left;
                const y = event.clientY - rect.top;
                const xPercent = (x / rect.width) * 100;
                const yPercent = (y / rect.height) * 100;
                const tiltX = ((xPercent - 50) / 50) * 4;
                const tiltY = -((yPercent - 50) / 50) * 4;

                card.style.setProperty("--spot-x", `${xPercent}%`);
                card.style.setProperty("--spot-y", `${yPercent}%`);
                card.style.setProperty("--tilt-x", `${tiltX}deg`);
                card.style.setProperty("--tilt-y", `${tiltY}deg`);
            });

            card.addEventListener("pointerleave", () => {
                card.style.removeProperty("--tilt-x");
                card.style.removeProperty("--tilt-y");
            });
        });
    }
}
