// Drives a headless Chrome over the DevTools protocol, with Node's built-in WebSocket.
// There are no dependencies: the browser is found on the machine, or named by CHROME_PATH.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  ...['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].map((variable) =>
    join(process.env[variable] ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ),
];

// Chrome ignores address changes beyond 200 in 10 seconds.
const SWEEP_PACE = 60;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function findChrome() {
  const found = [process.env.CHROME_PATH, ...CANDIDATES].find((path) => path && existsSync(path));
  if (!found) {
    throw new Error(
      'Chrome was not found. Install Google Chrome or set CHROME_PATH to its executable.',
    );
  }
  return found;
}

// Hosts the page loads from other sites (fonts). They are blocked, so runs are the same offline.
const BLOCKED = ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'];

export class Chrome {
  #process;
  #socket;
  #profile;
  #nextId = 0;
  #pending = new Map();
  #inflight = new Set();
  #origin = '';
  #loaded = false;

  /** Problems so far: exceptions, console errors and warnings, failed requests. */
  errors = [];

  static async launch({ width = 1360, height = 900, reducedMotion = true, webgl = false } = {}) {
    const chrome = new Chrome();
    try {
      await chrome.#start({ width, height, reducedMotion, webgl });
    } catch (error) {
      await chrome.close();
      throw error;
    }
    return chrome;
  }

  async #start({ width, height, reducedMotion, webgl }) {
    this.#profile = await mkdtemp(join(tmpdir(), 'city-performance-chrome-'));
    const flags = [
      '--headless=new',
      '--hide-scrollbars',
      ...(webgl ? [] : ['--disable-gpu']),
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      `--user-data-dir=${this.#profile}`,
      '--remote-debugging-port=0',
    ];
    // Software 3D for the tests of the map. Other tests run without it, as a browser with no 3D does.
    if (webgl) flags.push('--enable-unsafe-swiftshader');
    // The sandbox does not start in a container, which is where CI runs.
    if (process.env.CI) flags.push('--no-sandbox');
    this.#process = spawn(findChrome(), [...flags, 'about:blank'], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    // Chrome outlives a Node process that is stopped without closing it.
    process.once('exit', () => this.#process.kill());
    const url = await this.#debuggerUrl();
    const target = await this.#pageTarget(new URL(url).port);
    this.#socket = new WebSocket(target.webSocketDebuggerUrl);
    this.#socket.onmessage = (message) => this.#receive(JSON.parse(message.data));
    await new Promise((resolve, reject) => {
      this.#socket.onopen = resolve;
      this.#socket.onerror = () => reject(new Error('Could not connect to Chrome.'));
    });
    await Promise.all([
      this.#send('Runtime.enable'),
      this.#send('Log.enable'),
      this.#send('Page.enable'),
      this.#send('Network.enable'),
    ]);
    await this.#send('Network.setBlockedURLs', { urls: BLOCKED });
    // A headless page gets no focus events otherwise.
    await this.#send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await this.#send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
        { name: 'prefers-color-scheme', value: 'light' },
      ],
    });
    await this.resize(width, height);
  }

  // Chrome prints "DevTools listening on ws://..." when it is ready.
  #debuggerUrl() {
    return new Promise((resolve, reject) => {
      let log = '';
      const timer = setTimeout(
        () => reject(new Error(`Chrome did not start in 60 s. Output: ${log.slice(-500)}`)),
        60_000,
      );
      this.#process.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      this.#process.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited with code ${code}. Output: ${log.slice(-500)}`));
      });
      this.#process.stderr.on('data', (chunk) => {
        log += chunk;
        const match = log.match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
    });
  }

  async #pageTarget(port) {
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        const page = targets.find((target) => target.type === 'page');
        if (page) return page;
      } catch {
        // The endpoint is not up yet.
      }
      await sleep(100);
    }
    throw new Error('Chrome has no page to drive.');
  }

  #send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.#nextId;
      this.#pending.set(id, { resolve, reject, method });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  #receive(message) {
    if (message.id) {
      const call = this.#pending.get(message.id);
      this.#pending.delete(message.id);
      if (message.error) call?.reject(new Error(`${call.method}: ${message.error.message}`));
      else call?.resolve(message.result);
      return;
    }
    this.#observe(message.method, message.params);
  }

  #observe(method, params) {
    const here = (url) => !url || url.startsWith(this.#origin);
    switch (method) {
      case 'Runtime.exceptionThrown': {
        const { exception, text } = params.exceptionDetails;
        this.errors.push(`exception: ${exception?.description ?? text}`);
        break;
      }
      case 'Runtime.consoleAPICalled':
        if (params.type === 'error' || params.type === 'warning') {
          const text = params.args.map((arg) => arg.value ?? arg.description).join(' ');
          this.errors.push(`console.${params.type}: ${text}`);
        }
        break;
      case 'Log.entryAdded': {
        const { level, text, url } = params.entry;
        // Software 3D drawing, which the map tests switch on, reports this speed note on Linux.
        if (/GPU stall due to ReadPixels/.test(text)) break;
        // Console calls arrive twice, as a log entry too. Only the browser's own reports count here.
        if (
          (level === 'error' || level === 'warning') &&
          here(url) &&
          !['javascript', 'network'].includes(params.entry.source)
        ) {
          this.errors.push(`${params.entry.source} ${level}: ${text}${url ? ` (${url})` : ''}`);
        }
        break;
      }
      case 'Network.requestWillBeSent':
        this.#inflight.add(params.requestId);
        break;
      case 'Network.loadingFinished':
        this.#inflight.delete(params.requestId);
        break;
      case 'Network.loadingFailed':
        this.#inflight.delete(params.requestId);
        if (!params.canceled && params.blockedReason !== 'inspector') {
          this.errors.push(`request failed: ${params.errorText} (id ${params.requestId})`);
        }
        break;
      case 'Network.responseReceived':
        if (params.response.status >= 400 && here(params.response.url)) {
          this.errors.push(`request failed: ${params.response.status} ${params.response.url}`);
        }
        break;
    }
  }

  /** The problems collected so far, which are then forgotten. */
  takeErrors() {
    return this.errors.splice(0);
  }

  async resize(width, height = 900) {
    await this.#send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  /**
   * Opens an address of the site, such as "seattle/crime". The first call loads the page; later
   * calls change the address in place, as a visitor following a link does. Waits until it is still.
   */
  async open(site, address = '', sweep = false) {
    this.#origin = new URL(site).origin;
    if (!this.#loaded) {
      this.#loaded = true;
      await this.#send('Page.navigate', { url: `${site}index.html#${address}` });
      await this.waitFor(() => document.readyState === 'complete' && window.SRC, {
        description: 'the page to load',
        timeout: 60_000,
      });
    } else if (sweep) {
      await sleep(SWEEP_PACE);
      // Reduced-motion page sweeps need a completed route and a layout pass.
      // Wait for ResizeObserver, then for late nonprofit data to arrive and be drawn.
      await this.evaluate(async (hash) => {
        if (location.hash !== '#' + hash) {
          const changed = new Promise((done) =>
            addEventListener('hashchange', done, { once: true }),
          );
          location.hash = hash;
          await changed;
        }
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, address);
      await this.waitFor(
        () =>
          !document.getElementById('cn-l') &&
          !document.querySelector('.cm-wait') &&
          (document.getElementById('np').hidden ||
            document.getElementById('list').childElementCount),
        { description: `${address} to be drawn`, timeout: 20_000 },
      );
      if (!this.#inflight.size) return;
    } else {
      await this.evaluate((hash) => {
        location.hash = hash;
      }, address);
    }
    await this.waitUntilStill();
  }

  /** Moves the mouse onto the first element that matches, and clicks it. */
  async click(selector) {
    const point = await this.evaluate((query) => {
      const element = document.querySelector(query);
      if (!element) return null;
      element.scrollIntoView({ block: 'center', inline: 'center' });
      const box = element.getBoundingClientRect();
      return box.width && box.height
        ? { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        : null;
    }, selector);
    if (!point) throw new Error(`Nothing to click for "${selector}".`);
    await this.clickAt(point.x, point.y);
  }

  /** Moves the mouse to a point of the window, in CSS pixels. */
  async moveTo(x, y) {
    await this.#send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y,
      button: 'none',
      pointerType: 'mouse',
    });
  }

  /** Moves the mouse to a point of the window and clicks. */
  async clickAt(x, y, button = 'left') {
    await this.drag([[x, y]], button);
  }

  /**
   * Presses a mouse button at the first point, moves through the others and releases at the last.
   * A release can be outside the page's controls, as a visitor's can.
   */
  async drag(points, button = 'left') {
    const held = button === 'right' ? 2 : 1;
    const [start] = points;
    const at = ([x, y]) => ({ x, y, button, pointerType: 'mouse' });
    await this.#send('Input.dispatchMouseEvent', {
      ...at(start),
      type: 'mouseMoved',
      button: 'none',
    });
    await this.#send('Input.dispatchMouseEvent', {
      ...at(start),
      type: 'mousePressed',
      buttons: held,
      clickCount: 1,
    });
    for (const point of points.slice(1)) {
      await this.#send('Input.dispatchMouseEvent', {
        ...at(point),
        type: 'mouseMoved',
        buttons: held,
      });
    }
    await this.#send('Input.dispatchMouseEvent', {
      ...at(points.at(-1)),
      type: 'mouseReleased',
      buttons: 0,
      clickCount: 1,
    });
  }

  /** Presses and releases a key of the keyboard: an arrow key, or a character such as "+". */
  async press(key) {
    const codes = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
    const character = key.length === 1;
    const event = { key, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0) };
    await this.#send('Input.dispatchKeyEvent', {
      ...event,
      type: character ? 'keyDown' : 'rawKeyDown',
      text: character ? key : undefined,
    });
    await this.#send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  }

  /** A PNG of what the window shows, or of a part of it given in CSS pixels. */
  async screenshot(clip) {
    const { data } = await this.#send('Page.captureScreenshot', {
      format: 'png',
      ...(clip && { clip: { ...clip, scale: 1 } }),
    });
    return Buffer.from(data, 'base64');
  }

  /** Runs code in every page before its own scripts do. Call it before the first open(). */
  async runBeforeLoad(source) {
    await this.#send('Page.addScriptToEvaluateOnNewDocument', { source });
  }

  /** Chooses an option of a menu, as a visitor does, by its value. */
  async select(selector, value) {
    await this.evaluate(
      (query, wanted) => {
        const menu = document.querySelector(query);
        if (!menu) throw new Error(`No menu "${query}".`);
        const option = [...menu.options].find((candidate) => candidate.value === wanted);
        if (!option) throw new Error(`"${query}" has no option "${wanted}".`);
        menu.value = wanted;
        for (const type of ['input', 'change'])
          menu.dispatchEvent(new Event(type, { bubbles: true }));
      },
      selector,
      String(value),
    );
  }

  /** Replaces the text of an input and tells the page, as typing would. */
  async type(selector, text) {
    await this.evaluate(
      (query, value) => {
        const input = document.querySelector(query);
        if (!input) throw new Error(`No input "${query}".`);
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      selector,
      text,
    );
  }

  /** The Back button. */
  async back() {
    await this.evaluate(() => history.back());
    await this.waitUntilStill();
  }

  /** Runs a function (or an expression string) in the page. Arguments must be JSON. */
  async evaluate(code, ...args) {
    const expression =
      typeof code === 'function' ? `(${code})(...${JSON.stringify(args)})` : String(code);
    const { result, exceptionDetails } = await this.#send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (exceptionDetails) {
      const detail = exceptionDetails.exception?.description ?? exceptionDetails.text;
      throw new Error(`In the page: ${detail}`);
    }
    return result.value;
  }

  /** Waits until a function evaluated in the page returns something truthy. */
  async waitFor(condition, { description = 'a condition', timeout = 15_000, args = [] } = {}) {
    const deadline = Date.now() + timeout;
    for (;;) {
      if (await this.evaluate(condition, ...args).catch(() => false)) return;
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${description}.`);
      await sleep(40);
    }
  }

  /**
   * Waits until nothing is loading and the page has stopped changing: the same markup, height and
   * running animations on consecutive checks.
   */
  async waitUntilStill({ quiet = 3, timeout = 20_000 } = {}) {
    const snapshot = () =>
      this.evaluate(
        () =>
          `${document.querySelector('main')?.innerHTML.length}|${document.documentElement.scrollHeight}|${
            document.getAnimations().filter((animation) => animation.playState === 'running').length
          }`,
      );
    const deadline = Date.now() + timeout;
    let previous = '';
    let steady = 0;
    while (steady < quiet) {
      await sleep(40);
      const current = await snapshot();
      steady = current === previous && this.#inflight.size === 0 ? steady + 1 : 0;
      previous = current;
      if (Date.now() > deadline) {
        throw new Error(`The page did not settle in ${timeout / 1000} s (${previous}).`);
      }
    }
  }

  /** Stops Chrome and removes its temporary profile. Safe to call twice. */
  async close() {
    try {
      this.#socket?.close();
    } catch {
      // Already closed.
    }
    const child = this.#process;
    if (child && child.exitCode === null) {
      await new Promise((resolve) => {
        child.once('exit', resolve);
        child.kill();
        setTimeout(() => {
          child.kill('SIGKILL');
          resolve();
        }, 5000).unref();
      });
    }
    if (this.#profile) {
      await rm(this.#profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      this.#profile = null;
    }
  }
}
