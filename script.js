'use strict';

/* Everything here is progressive enhancement: the page content, layout, reveals and
   parallax all work without this file. It adds the portfolio, viewer, theme and menu. */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* ---------------------------------------------------------------------------
   Portfolio
   1) Preferred: read portfolio.json (no failed requests, supports real alt text).
   2) Fallback: scan assets/ for portfolio-N.ext and portfolio-N-M.ext (grouped posts),
      so dropping a numbered file in still works if the manifest is removed.
   --------------------------------------------------------------------------- */
const EXTENSIONS = ['jpg', 'png', 'jpeg', 'webp'];

async function urlExists(url) {
    try {
        return (await fetch(url, { method: 'HEAD' })).ok;
    } catch {
        return false;
    }
}

async function findVariant(base) {
    const hits = await Promise.all(EXTENSIONS.map(async (ext) => {
        const url = `assets/${base}.${ext}`;
        return (await urlExists(url)) ? url : null;
    }));
    return hits.find(Boolean) || null;
}

async function scanAssets() {
    const MAX_INDEX = 60, MAX_GROUP = 10, BATCH = 6;

    const probe = async (n) => {
        const single = await findVariant(`portfolio-${n}`);
        if (single) return { type: 'image', src: single, alt: `Portfolio piece ${n}` };
        const images = [];
        for (let sub = 1; sub <= MAX_GROUP; sub++) {
            const src = await findVariant(`portfolio-${n}-${sub}`);
            if (!src) break;
            images.push({ src, alt: `Portfolio piece ${n}, image ${sub}` });
        }
        return images.length ? { type: 'group', images } : { type: 'empty' };
    };

    const items = [];
    let emptyRun = 0;
    for (let start = 1; start <= MAX_INDEX; start += BATCH) {
        const indices = Array.from({ length: BATCH }, (_, i) => start + i).filter((n) => n <= MAX_INDEX);
        const results = await Promise.all(indices.map(probe));
        for (const result of results) {
            if (result.type === 'empty') {
                if (++emptyRun >= 2) return items;
            } else {
                emptyRun = 0;
                items.push(result);
            }
        }
    }
    return items;
}

function fromManifest(list) {
    return list.map((entry, i) => {
        if (Array.isArray(entry.group)) {
            return {
                type: 'group',
                images: entry.group.map((img, s) => ({
                    src: `assets/${img.src}`,
                    alt: img.alt || `Portfolio piece ${i + 1}, image ${s + 1}`
                }))
            };
        }
        return { type: 'image', src: `assets/${entry.src}`, alt: entry.alt || `Portfolio piece ${i + 1}` };
    });
}

async function loadPortfolio() {
    try {
        const response = await fetch('portfolio.json');
        if (!response.ok) throw new Error('no manifest');
        return fromManifest(await response.json());
    } catch {
        return scanAssets();
    }
}

async function initPortfolio() {
    const grid = $('#portfolio-grid');
    if (!grid) return;

    const items = await loadPortfolio();
    if (!items.length) {
        grid.textContent = 'Portfolio pieces are on their way.';
        return;
    }

    // One flat, ordered list for the viewer, so prev/next walks the whole portfolio (grouped posts included).
    const slides = [];
    const pad = (n) => String(n).padStart(2, '0');

    items.forEach((item, i) => {
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'portfolio-tile';
        const first = item.type === 'group' ? item.images[0] : item;
        const startSlide = slides.length;

        if (item.type === 'group') {
            item.images.forEach((img, s) => slides.push({ ...img, caption: `${pad(i + 1)} / ${pad(items.length)} · image ${s + 1} of ${item.images.length}` }));
        } else {
            slides.push({ src: item.src, alt: item.alt, caption: `${pad(i + 1)} / ${pad(items.length)}` });
        }

        const img = document.createElement('img');
        // `loading` must be set BEFORE `src` on script-created images, or the download starts immediately
        // and lazy-loading (and the hidden-tile savings) silently do nothing.
        img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 1080;
        img.height = 1350;
        img.alt = first.alt;
        img.src = first.src;
        tile.append(img);

        const overlay = document.createElement('span');
        overlay.className = 'tile-overlay';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.textContent = 'View';
        tile.append(overlay);

        const num = document.createElement('span');
        num.className = 'tile-num';
        num.setAttribute('aria-hidden', 'true');
        num.textContent = pad(i + 1);
        tile.append(num);

        if (item.type === 'group') {
            const badge = document.createElement('span');
            badge.className = 'tile-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.textContent = `1 / ${item.images.length}`;
            tile.append(badge);
        }

        tile.addEventListener('click', () => openViewer(startSlide));
        grid.append(tile);
    });

    /* "View full portfolio" — CSS hides the later tiles, this just flips the state. */
    const viewAll = $('#portfolio-view-all');
    if (viewAll) {
        viewAll.hidden = grid.children.length <= 3;
        viewAll.addEventListener('click', () => {
            const expanded = grid.classList.toggle('is-expanded');
            viewAll.setAttribute('aria-expanded', String(expanded));
            viewAll.textContent = expanded ? 'Show less' : 'View full portfolio';
            if (!expanded) grid.scrollIntoView({ block: 'start' });
        });
    }

    /* ----- Viewer (native modal <dialog>) ----- */
    const dialog = $('#lightbox');
    const viewerImg = $('#lb-img');
    const caption = $('#lb-caption');
    let current = 0;

    function show(index) {
        current = (index + slides.length) % slides.length;
        const slide = slides[current];
        viewerImg.src = slide.src;
        viewerImg.alt = slide.alt;
        caption.textContent = slide.caption;
    }

    function openViewer(index) {
        show(index);
        dialog.showModal();
    }

    $('#lb-prev').addEventListener('click', () => show(current - 1));
    $('#lb-next').addEventListener('click', () => show(current + 1));

    dialog.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') show(current - 1);
        else if (event.key === 'ArrowRight') show(current + 1);
    });

    // Light dismiss (click outside the image). Native where `closedby` exists; a small fallback elsewhere.
    if (!('closedBy' in HTMLDialogElement.prototype)) {
        const outside = (e, el) => {
            const r = el.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
        dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
    }
}

const portfolioReady = initPortfolio();

/* ---------------------------------------------------------------------------
   Theme: system by default; the toggle pins light or dark and can return to system.
   The pre-paint part of this lives in an inline script in <head>.
   --------------------------------------------------------------------------- */
(() => {
    const meta = $('meta[name="color-scheme"]');
    const toggle = $('#theme-toggle');
    if (!meta || !toggle) return;

    const system = matchMedia('(prefers-color-scheme: dark)');
    const rendered = () => (meta.content === 'dark' || meta.content === 'light')
        ? meta.content
        : (system.matches ? 'dark' : 'light');

    function sync() {
        const mode = rendered();
        toggle.dataset.mode = mode;
        toggle.setAttribute('aria-label', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }

    toggle.addEventListener('click', () => {
        const target = rendered() === 'dark' ? 'light' : 'dark';
        const systemMode = system.matches ? 'dark' : 'light';
        try {
            if (target === systemMode) localStorage.removeItem('color-scheme'); // back to "follow system"
            else localStorage.setItem('color-scheme', target);
        } catch { /* storage blocked: the choice just won't persist */ }
        meta.content = target === systemMode ? 'light dark' : target;
        sync();
    });

    system.addEventListener('change', sync);
    addEventListener('storage', (event) => {
        if (event.key !== 'color-scheme') return;
        meta.content = (event.newValue === 'light' || event.newValue === 'dark') ? event.newValue : 'light dark';
        sync();
    });
    sync();
})();

/* ---------------------------------------------------------------------------
   Mobile menu (full-screen overlay) — the rest of the page is made inert while it is open.
   --------------------------------------------------------------------------- */
(() => {
    const button = $('#menu-toggle');
    const nav = $('#site-nav');
    if (!button || !nav) return;

    const desktop = matchMedia('(min-width: 56.01rem)');
    const background = () => $$('main, .site-footer, .skip-link');

    function setOpen(open, { restoreFocus = false } = {}) {
        nav.classList.toggle('is-open', open);
        button.setAttribute('aria-expanded', String(open));
        button.textContent = open ? 'Close' : 'Menu';
        background().forEach((el) => { el.inert = open; });
        if (open) $('a', nav).focus();
        else if (restoreFocus) button.focus();
    }

    button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false, { restoreFocus: true });
    });
    desktop.addEventListener('change', (event) => { if (event.matches) setOpen(false); });
})();

/* ---------------------------------------------------------------------------
   Scrollspy: marks the current section in the nav (and the compact mobile label).
   --------------------------------------------------------------------------- */
(() => {
    const links = $$('.site-nav a');
    const label = $('#current-section');
    const byId = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const sections = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    if (!sections.length) return;

    let activeId = null;
    const spy = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) activeId = entry.target.id;
            else if (activeId === entry.target.id) activeId = null;
        });
        links.forEach((a) => {
            if (byId.get(activeId) === a) a.setAttribute('aria-current', 'location');
            else a.removeAttribute('aria-current');
        });
        if (label) label.textContent = activeId ? byId.get(activeId).textContent : '';
    }, { rootMargin: '-45% 0px -50% 0px' });

    sections.forEach((section) => spy.observe(section));
})();

/* ---------------------------------------------------------------------------
   Contact form. Posts straight to the Google Form behind it, so replies land in its Sheet.
   Google's endpoint can't be read cross-origin (no-cors), so success means "the request went out"; the
   checks below mirror the Form's own rules so a rejection is unlikely.
   Without JavaScript the <form> still posts to Google in a new tab.
   --------------------------------------------------------------------------- */
(() => {
    const form = $('#contact-form');
    if (!form) return;
    const button = $('button[type="submit"]', form);
    const status = $('#form-status');
    const success = $('#form-success');
    const trap = $('input[name="website"]', form);
    const buttonLabel = button.firstChild.textContent;

    // ---- Validation feedback: aria-invalid follows the visual :user-invalid state (never before interaction) ----
    const linkError = (el, shown) => {
        const errorId = el.dataset.error;
        if (!errorId) return;
        const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== errorId);
        if (shown) ids.push(errorId);
        if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
        else el.removeAttribute('aria-describedby');
    };

    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', 'polite');
    announcer.className = 'visually-hidden';
    document.body.append(announcer);
    let announceTimer;
    const announceError = (el) => {
        const error = document.getElementById(el.dataset.error);
        if (!error) return;
        const label = el.labels?.[0]?.firstChild?.textContent.trim();
        clearTimeout(announceTimer);
        announcer.textContent = '';
        // Wait until the screen reader has finished announcing the field that receives focus next.
        announceTimer = setTimeout(() => { announcer.textContent = `${label}: ${error.textContent}`; }, 500);
    };

    const announced = new WeakSet();
    const syncAria = (el, announce = false) => {
        if (!el.matches?.('input')) return;
        if (el.matches(':user-invalid')) {
            if (announce && !announced.has(el)) { announceError(el); announced.add(el); }
            el.setAttribute('aria-invalid', 'true');
            linkError(el, true);
        } else {
            el.setAttribute('aria-invalid', 'false');
            linkError(el, false);
            announced.delete(el);
        }
    };

    $$('input', form).forEach((el) => syncAria(el));
    form.addEventListener('blur', (e) => syncAria(e.target, true), true);
    form.addEventListener('input', (e) => syncAria(e.target));
    form.addEventListener('invalid', (e) => syncAria(e.target), true);

    // ---- Submit ----
    const setStatus = (html) => { status.innerHTML = html; };

    form.addEventListener('submit', async (event) => {
        // Native validation already ran (and focused the first invalid field) if we got here.
        if (trap.value) {            // a bot filled the trap: pretend it worked, send nothing
            event.preventDefault();
            form.hidden = true; success.hidden = false; success.focus();
            return;
        }
        event.preventDefault();

        const body = new URLSearchParams();
        for (const [name, value] of new FormData(form)) {
            if (name.startsWith('entry.')) body.append(name, String(value).trim());
        }

        setStatus('');
        button.disabled = true;      // only after a valid submit, to stop double-posts
        button.firstChild.textContent = 'Sending\u2026 ';

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
            await fetch(form.action, {
                method: 'POST',
                mode: 'no-cors',
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
                body,
                signal: controller.signal,
            });
            form.hidden = true;
            success.hidden = false;
            success.focus();
            form.reset();
        } catch {
            setStatus('That didn\u2019t go through. Check your connection and try again, or '
                + '<a href="https://www.linkedin.com/in/evan-colclough-8052a717b/" target="_blank" rel="noopener noreferrer">message me on LinkedIn</a>.');
            button.disabled = false;
            button.firstChild.textContent = buttonLabel;
        } finally {
            clearTimeout(timeout);
        }
    });
})();

/* ---------------------------------------------------------------------------
   Clean URLs: in-page links scroll to their section without adding "#section" to the address bar.
   Focus still moves to the section (keyboard and screen-reader users land where they jumped), and
   the links keep working as ordinary #anchors if JavaScript is off.
   --------------------------------------------------------------------------- */
(() => {
    const clean = () => {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    };

    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('a[href^="#"]');
        if (!link) return;
        const id = decodeURIComponent(link.getAttribute('href').slice(1));
        const target = id ? document.getElementById(id) : null;
        if (!target) return;

        event.preventDefault();
        target.scrollIntoView();   // honours CSS scroll-behavior (smooth unless the visitor prefers reduced motion) and scroll-margin
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        clean();
    });

    // Arrived via a link that already had a #hash (an old bookmark, a shared link): keep the scroll, drop the hash.
    // The portfolio grid is built by script after the browser's first jump, which shifts the page down.
    // Once the page has loaded and the grid exists, re-align to the target once, then drop the hash.
    if (location.hash.length > 1) {
        const loaded = document.readyState === 'complete' ? Promise.resolve() : new Promise((r) => addEventListener('load', r, { once: true }));
        Promise.all([loaded, portfolioReady.catch(() => {})]).then(() => {
            const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
            if (target) target.scrollIntoView({ behavior: 'instant' });
            clean();
        });
    }
})();
