// Functions that run inside the page. Each one is self-contained: it is sent to the browser as text.

/** What is wrong with the page that is showing. Returns a list of short descriptions. */
export function pageProblems() {
  const problems = [];
  const views = document.querySelectorAll('main > .grid:not([hidden])');
  if (views.length !== 1) return [`${views.length} views are showing, expected 1`];
  const [view] = views;

  if (document.documentElement.scrollWidth > innerWidth) {
    problems.push(`scrolls sideways (${document.documentElement.scrollWidth} px in ${innerWidth})`);
  }
  const empty = view.querySelector('[data-empty]');
  if (
    empty
      ? !empty.querySelector('p')?.textContent.trim()
      : view.children.length < 2 || view.textContent.trim().length < 80
  )
    problems.push('page is empty');
  for (const chart of view.querySelectorAll('svg')) {
    if (!chart.closest('[hidden]') && chart.clientWidth > 40 && !chart.childElementCount) {
      problems.push(
        `blank chart (${chart.parentElement.className || chart.parentElement.tagName})`,
      );
    }
  }

  // Unfinished text shows up as one of these words, or as a template that was never filled in.
  const unfinished = /\b(NaN|undefined|null|Infinity)\b|\$\{/;
  const scanned = [...document.querySelectorAll('.top, .tools'), view];
  for (const root of scanned) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      const values =
        node.nodeType === Node.TEXT_NODE
          ? [['text', node.data]]
          : [...node.attributes]
              .filter(({ name }) => name !== 'class')
              .map(({ name, value }) => [`${name}=`, value]);
      for (const [kind, value] of values) {
        const found = value.match(unfinished);
        if (found) {
          const at = found.index;
          problems.push(
            `"${found[0]}" in ${kind} ${JSON.stringify(value.slice(Math.max(0, at - 30), at + 30))}`,
          );
        }
      }
    }
  }
  return problems.slice(0, 10);
}

/**
 * Cards that start on one line must end on one line. A card may stand beside a stack that ends
 * where it ends. Returns descriptions of the rows that are uneven.
 */
export function unevenRows() {
  const view = document.querySelector('main > .grid:not([hidden])');
  const blocks = [...view.children]
    .filter((element) => element.getBoundingClientRect().height > 0)
    .map((element) => {
      const box = element.getBoundingClientRect();
      const heading = element.querySelector('h1,h2,h3');
      const cards = element.matches('.card') ? [element] : [...element.querySelectorAll('.card')];
      const bottoms = cards.map((card) => card.getBoundingClientRect().bottom);
      return {
        left: box.left,
        right: box.right,
        top: Math.round(box.top + scrollY),
        bottom: Math.round(Math.max(...bottoms, cards.length ? 0 : box.bottom) + scrollY),
        name: (heading?.textContent || element.id || element.className).trim().slice(0, 30),
      };
    });
  const problems = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const [a, b] = [blocks[i], blocks[j]];
      if (Math.abs(a.top - b.top) >= 3 || Math.abs(a.bottom - b.bottom) <= 2) continue;
      const [taller, shorter] = a.bottom > b.bottom ? [a, b] : [b, a];
      const stacked = blocks.some(
        (other) =>
          other !== taller &&
          other.top > shorter.bottom &&
          Math.abs(other.bottom - taller.bottom) < 3 &&
          other.left < shorter.right &&
          other.right > shorter.left,
      );
      if (!stacked)
        problems.push(`"${a.name}" and "${b.name}" end ${a.bottom - b.bottom} px apart`);
    }
  }
  return problems;
}

/** Opens the sources card of every heading that has one. Returns what is wrong, and a count. */
export function checkSourceCards() {
  const problems = [];
  let opened = 0;
  const view = document.querySelector('main > .grid:not([hidden])');
  for (const heading of view.querySelectorAll('[data-src]')) {
    const title = heading.querySelector('.sc-t');
    if (!title) continue;
    const key = heading.dataset.src;
    for (let d = title.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    title.scrollIntoView({ block: 'center' });
    window.SRC.open(title);
    opened++;
    const card = window.SRC.card;
    const box = card.getBoundingClientRect();
    const anchor = title.getBoundingClientRect();
    const links = [...card.querySelectorAll('a')];
    if (!card.classList.contains('on')) problems.push(`${key}: the card did not open`);
    else {
      if (!links.length) problems.push(`${key}: no links`);
      for (const link of links) {
        if (!/^https:\/\/\S+$/.test(link.href)) problems.push(`${key}: ${link.href} is not https`);
        if (link.target !== '_blank' || !/noopener/.test(link.rel)) {
          problems.push(`${key}: ${link.href} does not open safely in a new tab`);
        }
      }
      const outside =
        box.left < -0.5 ||
        box.top < -0.5 ||
        box.right > innerWidth + 0.5 ||
        box.bottom > innerHeight + 0.5;
      if (outside) {
        const edges = [box.left, box.top, box.right, box.bottom].map(Math.round);
        problems.push(
          `${key}: card is outside the window (${edges}) in ${innerWidth}x${innerHeight}`,
        );
      }
      const overlaps =
        box.left < anchor.right &&
        box.right > anchor.left &&
        box.top < anchor.bottom &&
        box.bottom > anchor.top;
      if (overlaps) problems.push(`${key}: the card covers its title`);
      if (/\b(NaN|undefined|null)\b/.test(card.textContent))
        problems.push(`${key}: unfinished text`);
    }
    window.SRC.close();
  }
  return { problems, opened };
}
