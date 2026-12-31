// Bar, column and interval transitions for New York's charts.
const COLUMN_MS = 485;
const STEP_MS = 460;
const SEGMENT_MS = 370;
const LABEL_SPACE = '3.1em';
const LABEL_GAP = 8;
const YEAR_STAGGER = 32;
const ROW_STAGGER = 19;
const SERIES_STAGGER = 75;
const MOVER_STAGGER = 17;
const PURPOSE_STAGGER = 18;
const BOROUGH_DELAY = 140;
const BOROUGH_STAGGER = 22;
const SEGMENT_STAGGER = 42;
const SEGMENT_ROW_STAGGER = 20;
const MAX_ROW_DELAY = 10 * ROW_STAGGER;
const MAX_JUDGE_DELAY = 12 * MOVER_STAGGER;
const STEP_STAGGER = 110;

function position({ track, save }, key, element, start) {
  const x = parseFloat(element.style.left);
  if (
    track(key, [x], start == null ? null : [start], ([value]) => {
      element.style.left = value + '%';
    })
  )
    save(element);
}

function rankChanges({ all, track, save }) {
  // Read rank offsets together, before any writes. Keep a moving bar
  // and its label together when the order changes between years.
  const offsets = all('.mv,#npur button').map((row) => {
    const button = row.matches('button') ? row : row.firstElementChild;
    const key = button.dataset.p || button.dataset.go || button.dataset.o;
    return { row, key, y: row.offsetTop - row.parentElement.firstElementChild.offsetTop };
  });
  for (const { row, key, y } of offsets) {
    if (
      track('rank' + key, [y], null, ([top]) => {
        row.style.transform = 'translateY(' + (top - y) + 'px)';
      })
    )
      save(row);
  }
}

function years({ all, track, save, entering, numbers }) {
  // Columns with data-mh are animated by cityMarks().
  all(':is(.yrs,#trend,.tr) i:not([data-mh])').forEach((element, i) => {
    const height = parseFloat(element.style.height);
    // Scale within the final slot so the card and baseline never move.
    if (
      track(
        'year' + i,
        [height],
        [0],
        ([value]) => {
          if (height > 0) element.style.transform = 'scaleY(' + value / height + ')';
          else element.style.height = value + 'px';
        },
        entering ? i * YEAR_STAGGER : 0,
        entering ? COLUMN_MS : undefined,
      )
    ) {
      save(element);
      element.style.transformOrigin = 'bottom';
    }
    numbers('yearText' + i, element.previousElementSibling);
  });
}

function spending({ all, entering, numbers, bar }) {
  all('.row').forEach((row, i) => {
    const key = 'row' + row.firstElementChild.textContent;
    all('.t i', row).forEach((element, index) =>
      bar(
        key + index,
        element,
        entering ? Math.min(i * ROW_STAGGER, MAX_ROW_DELAY) + index * SERIES_STAGGER : 0,
      ),
    );
    numbers(key + 'amount', row.querySelector('b'));
    numbers(key + 'change', row.children[1]);
  });
}

function movers({ all, track, save, entering, numbers }) {
  all('.mv').forEach((row, i) => {
    const button = row.firstElementChild;
    const key = 'move' + (button.dataset.go || button.dataset.o);
    const element = row.querySelector('i');
    const label = row.querySelector('span');
    const width = parseFloat(element.style.width);
    const left = parseFloat(element.style.left);
    const negative = !!element.style.opacity;
    const zero = negative ? left + width : left;
    if (
      track(
        key,
        [zero, negative ? -width : width],
        [zero, 0],
        ([origin, delta]) => {
          element.style.left = origin + Math.min(delta, 0) + '%';
          element.style.width = Math.abs(delta) + '%';
          label.style.left = 'calc(' + (origin + Math.max(delta, 0)) + '% + ' + LABEL_GAP + 'px)';
        },
        entering ? i * MOVER_STAGGER : 0,
      )
    ) {
      save(element);
      save(label);
    }
    numbers(key, label);
  });
}

function purposes({ all, track, save, entering, numbers, bar }) {
  all('#npur button').forEach((row, i) => {
    const key = 'purpose' + row.dataset.p;
    const rail = row.querySelector('.sb');
    all('i', rail).forEach((element, index) => {
      bar(key + index, element, entering ? i * PURPOSE_STAGGER + index * SERIES_STAGGER : 0);
      const muted =
        row.parentElement.classList.contains('f') && row.getAttribute('aria-pressed') !== 'true';
      let opacity = element.style.opacity === '' ? 1 : +element.style.opacity;
      if (muted) opacity = 0.25;
      if (
        track(key + 'base' + index, [opacity], null, ([value]) =>
          element.style.setProperty('opacity', value, 'important'),
        )
      )
        save(element);
    });
    numbers(key, row.querySelector('b'));
    numbers(key + 'change', row.lastElementChild);
  });
}

function segments({ all, track, save, entering, numbers, bar }) {
  all('.ds').forEach((row, i) => {
    all('i', row).forEach((element, index) => {
      const key = 'part' + i + '-' + index;
      // Leave printed percentages in place while filling the rest of each segment.
      const label = element.textContent ? LABEL_SPACE : '0px';
      if (
        track(
          'reveal' + key,
          [1],
          entering ? [0] : null,
          ([progress]) => {
            element.style.clipPath =
              'inset(0 max(0px, calc(' + (100 - 100 * progress) + '% - ' + label + ')) 0 0)';
          },
          i * SEGMENT_ROW_STAGGER + index * SEGMENT_STAGGER,
          SEGMENT_MS,
        )
      )
        save(element);
      bar(key, element, 0, parseFloat(element.style.width));
      numbers(key, element);
    });
  });
}

function waterfall({ all, track, save, entering }) {
  all('.wp i').forEach((element, i) => {
    // Each step grows from the level the one before it reached.
    const low = parseFloat(element.style.bottom);
    const height = parseFloat(element.style.height);
    if (
      track(
        'step' + i,
        [low, height],
        [element.dataset.n === '1' ? low + height : low, 0],
        ([y, value]) => {
          element.style.bottom = y + '%';
          element.style.height = value + '%';
        },
        entering ? i * STEP_STAGGER : 0,
        entering ? STEP_MS : undefined,
      )
    )
      save(element);
  });
}

function rearrests(context) {
  const { all, entering, numbers, bar } = context;
  all('#rt .pt').forEach((row, i) => {
    const x = parseFloat(row.querySelector('i').style.left);
    all('u', row).forEach((element, index) => position(context, 'past' + i + index, element, x));
    position(context, 'gapAt' + i, row.querySelector('i'));
    bar('gap' + i, row.querySelector('i'));
  });
  all('#ot .ob').forEach((row, i) => {
    const group = row.parentElement;
    bar('open' + i, row.firstElementChild, entering ? i * MOVER_STAGGER : 0);
    for (const className of ['oa', 'oo', 'os'])
      numbers(className + i, group.querySelector('.' + className));
  });
  all('#jt button').forEach((row, i) =>
    bar(
      'judge' + row.dataset.j,
      row.querySelector('i'),
      entering ? Math.min(i * MOVER_STAGGER, MAX_JUDGE_DELAY) : 0,
    ),
  );
  all('.jr').forEach((row, i) => {
    const dot = row.querySelector('u');
    if (!dot) return;
    const tick = row.querySelector('s');
    const range = row.querySelector('i');
    const x = parseFloat((tick || dot).style.left);
    position(context, 'dot' + i, dot, x);
    if (tick) position(context, 'expected' + i, tick);
    position(context, 'low' + i, range, x);
    bar('interval' + i, range);
    numbers('actual' + i, row.querySelector('em'));
    numbers('expect' + i, row.querySelector('p span'));
  });
}

export function bars(context) {
  rankChanges(context);
  years(context);
  spending(context);
  movers(context);
  purposes(context);
  context
    .all('.br i')
    .forEach((element, i) => context.bar('boro' + i, element, BOROUGH_DELAY + i * BOROUGH_STAGGER));
  segments(context);
  waterfall(context);
  rearrests(context);
}
