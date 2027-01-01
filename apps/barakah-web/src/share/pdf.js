/**
 * Draws a PDF on this device, page under page. Loaded only when someone opens one.
 * pdf.js reads the file in a worker from our own site. Only pictures of the pages are made: scripts inside
 * a PDF have nothing to run them, and links and forms are drawn but do nothing.
 * Its WebAssembly parts are off, because the site's security policy does not allow them.
 */
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import PdfWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs?worker";
import { icon } from "../daily/icons.js";

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const [LEAST, MOST] = [ZOOMS[0], ZOOMS.at(-1)];
/** About 40 MB a page, so a phone keeps the few pages near the screen without running out. */
const MOST_PIXELS = 10_000_000;

/**
 * @param {{ view: HTMLElement, tools: HTMLElement, data: Uint8Array, name: string, askPassword: (wrong: boolean) => Promise<string> }} given
 * Ends when the first page is on the screen. Fails when it cannot be.
 */
export async function showPdf({ view, tools, data, name, askPassword }) {
  const worker = new PdfWorker();
  const broken = new Promise((_, fail) => worker.addEventListener("error", () => fail(new Error("The PDF reader did not load"))));
  const port = pdfjs.PDFWorker.create({ port: worker });
  const stop = () => {
    port.destroy();
    worker.terminate();
  };
  try {
    return await Promise.race([broken, draw({ view, tools, name, file: await Promise.race([broken, open(port, data, askPassword)]) })]);
  } catch (error) {
    stop();
    throw error;
  }
}

async function open(worker, data, askPassword) {
  let password;
  for (;;) {
    try {
      // The reader takes the bytes it is given, and Save still needs them: it gets a copy.
      return await pdfjs.getDocument({ data: data.slice(), worker, password, useWasm: false, disableWorkerRendering: true, enableXfa: false, verbosity: 0 }).promise;
    } catch (error) {
      if (error?.name !== "PasswordException") throw error;
      password = await askPassword(password !== undefined);
    }
  }
}

async function draw({ view, tools, name, file }) {
  const count = file.numPages;
  const scroller = document.createElement("div");
  scroller.className = "pdf-pages";
  scroller.tabIndex = 0;
  scroller.setAttribute("role", "region");
  scroller.setAttribute("aria-label", `${name}, ${count} ${count === 1 ? "page" : "pages"}`);
  const pages = Array.from({ length: count }, (_, at) => {
    const box = document.createElement("div");
    box.className = "pdf-page";
    box.innerHTML = `<p class="sr-only">Page ${at + 1} of ${count}</p>`;
    scroller.append(box);
    return { n: at + 1, box, canvas: null, words: null, width: 0, task: null, failed: false };
  });
  const firstPage = await file.getPage(1);
  const { width, height } = firstPage.getViewport({ scale: 1 });
  // Until a page has been read, it is taken to be the shape of the first one.
  for (const page of pages) page.box.style.setProperty("aspect-ratio", `${width} / ${height}`);
  tools.innerHTML = `<span class="pdf-count" data-pdf-count>Page 1 of ${count}</span>
    <span class="pdf-zoom" role="group" aria-label="Zoom"><button type="button" data-zoom="out" aria-label="Zoom out">${icon("minus")}</button>
    <button type="button" data-zoom="fit" aria-label="100%, fit the width">100%</button><button type="button" data-zoom="in" aria-label="Zoom in">${icon("plus")}</button></span>`;
  view.replaceChildren(scroller);

  let now = 1;
  let zoom = 1;
  let working = false;
  const near = new Set();
  const wanted = (page) => Math.round(page.box.clientWidth * Math.min(devicePixelRatio || 1, 3));

  const clear = (page) => {
    page.task?.cancel();
    page.words?.remove();
    if (page.canvas) {
      // Safari gives the memory back only when the canvas is made empty.
      page.canvas.width = page.canvas.height = 0;
      page.canvas.remove();
    }
    Object.assign(page, { canvas: null, words: null, width: 0 });
  };

  const drawPage = async (page) => {
    const sheet = await file.getPage(page.n);
    const plain = sheet.getViewport({ scale: 1 });
    page.box.style.setProperty("aspect-ratio", `${plain.width} / ${plain.height}`);
    const across = wanted(page);
    const scale = Math.min(across / plain.width, Math.sqrt(MOST_PIXELS / (plain.width * plain.height)));
    const viewport = sheet.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    canvas.setAttribute("aria-hidden", "true");
    page.task = sheet.render({ canvas, viewport });
    try {
      await page.task.promise;
    } catch (error) {
      canvas.width = canvas.height = 0;
      throw error;
    } finally {
      page.task = null;
    }
    const words = document.createElement("p");
    words.className = "sr-only";
    words.textContent = await sheet.getTextContent().then(({ items }) => items.map((x) => x.str + (x.hasEOL ? "\n" : "")).join(""), () => "");
    clear(page);
    Object.assign(page, { canvas, words, width: across });
    page.box.append(canvas, words);
    sheet.cleanup();
  };

  /** One page at a time, the nearest first. */
  const work = async () => {
    if (working) return;
    working = true;
    for (;;) {
      const [page] = [...near].filter((x) => !x.failed && Math.abs(x.width - wanted(x)) > 1).sort((a, b) => Math.abs(a.n - now) - Math.abs(b.n - now));
      if (!page) break;
      try {
        await drawPage(page);
        if (!near.has(page)) clear(page);
      } catch (error) {
        if (error?.name === "RenderingCancelledException") continue;
        page.failed = true;
        const sorry = document.createElement("p");
        sorry.className = "pdf-sorry";
        sorry.textContent = "This page could not be drawn. Save the file to see it.";
        page.box.append(sorry);
      }
    }
    working = false;
  };

  await drawPage(pages[0]);

  const countWords = tools.querySelector("[data-pdf-count]");
  const fit = tools.querySelector('[data-zoom="fit"]');
  let asked = 0;
  const follow = () => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      if (!scroller.isConnected) return removeEventListener("scroll", follow);
      const line = innerHeight * 0.45;
      now = (pages.findLast((page) => page.box.getBoundingClientRect().top <= line) ?? pages[0]).n;
      countWords.textContent = `Page ${now} of ${count}`;
    });
  };
  addEventListener("scroll", follow, { passive: true });

  const byBox = new Map(pages.map((page) => [page.box, page]));
  const watch = new IntersectionObserver((seen) => {
    for (const { target, isIntersecting } of seen) {
      const page = byBox.get(target);
      if (isIntersecting) near.add(page);
      else {
        near.delete(page);
        clear(page);
      }
    }
    void work();
  }, { rootMargin: "80% 0px" });
  for (const page of pages) watch.observe(page.box);

  let settle = 0;
  const sharpen = () => {
    clearTimeout(settle);
    settle = setTimeout(work, 150);
  };
  new ResizeObserver(sharpen).observe(scroller);

  /** Keeps the spot at (x, y) on the screen where it is while the pages grow or shrink around it. */
  const zoomTo = (next, x = scroller.getBoundingClientRect().left + scroller.clientWidth / 2, y = innerHeight / 2) => {
    const level = Math.min(MOST, Math.max(LEAST, next));
    if (level === zoom) return;
    const { box } = pages.findLast((page) => page.box.getBoundingClientRect().top <= y) ?? pages[0];
    const before = box.getBoundingClientRect();
    const [across, down] = [(x - before.left) / before.width, (y - before.top) / before.height];
    zoom = level;
    scroller.style.setProperty("--zoom", zoom);
    const after = box.getBoundingClientRect();
    scroller.scrollLeft += after.left + across * after.width - x;
    scrollBy({ top: after.top + down * after.height - y, behavior: "instant" });
    fit.textContent = `${Math.round(zoom * 100)}%`;
    fit.setAttribute("aria-label", `${fit.textContent}, fit the width`);
    tools.querySelector('[data-zoom="out"]').disabled = zoom <= LEAST;
    tools.querySelector('[data-zoom="in"]').disabled = zoom >= MOST;
    sharpen();
    follow();
  };
  const step = (way) => zoomTo(way === "fit" ? 1 : way === "in" ? ZOOMS.find((z) => z > zoom + 0.01) ?? MOST : ZOOMS.findLast((z) => z < zoom - 0.01) ?? LEAST);
  tools.addEventListener("click", (event) => {
    const way = event.target.closest("[data-zoom]")?.dataset.zoom;
    if (way) step(way);
  });
  scroller.addEventListener("keydown", (event) => {
    const way = { "+": "in", "=": "in", "-": "out", _: "out", 0: "fit" }[event.key];
    if (!way || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    step(way);
  });

  let pinch = null;
  const spread = ([a, b]) => ({ apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 });
  scroller.addEventListener("touchstart", (event) => {
    pinch = event.touches.length === 2 ? { ...spread(event.touches), zoom } : null;
  }, { passive: true });
  scroller.addEventListener("touchmove", (event) => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const { apart, x, y } = spread(event.touches);
    zoomTo(pinch.zoom * (apart / pinch.apart), x, y);
  }, { passive: false });
  // Two fingers on a trackpad arrive as a wheel with Ctrl held.
  scroller.addEventListener("wheel", (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    zoomTo(zoom * Math.exp(-event.deltaY / 100), event.clientX, event.clientY);
  }, { passive: false });
}
