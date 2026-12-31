// The courthouse wall sits behind the dots. The portico covers them as they pass.
const COLUMNS = 6;
const STEPS = 5;
const MAX_ROOF_HEIGHT = 50;
const PHONE_ROOF_HEIGHT = 28;

function masonry(context, left, width, dark) {
  const stone = (brightness) => {
    const shade = dark ? Math.round(46 + (brightness - 120) * 0.82) : brightness;
    return 'rgb(' + shade + ',' + (shade - 1) + ',' + (shade - (dark ? 2 : 5)) + ')';
  };
  const fade = (x0, y0, x1, y1, ...stops) => {
    const fill = context.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([position, brightness]) => fill.addColorStop(position, stone(brightness)));
    return fill;
  };
  const rect = (x, y, width, height, fill) => {
    context.fillStyle = fill;
    context.fillRect(x, y, width, height);
  };
  const shape = (points, fill) => {
    context.fillStyle = fill;
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fill();
  };
  const slab = (y, over, height, light = 250, shadow = 212) => {
    rect(
      left - over,
      y,
      width + over * 2,
      height,
      fade(0, y, 0, y + height, [0, light], [1, shadow]),
    );
    rect(left - over, y + height - 1, width + over * 2, 1, stone(158));
  };
  return { stone, fade, rect, shape, slab };
}

function wall({ rect, fade, stone }, { left, top, bottom, x, width, height, scale, pitch, dark }) {
  rect(left + 3, top, width - 6, height, fade(0, top, 0, bottom, [0, 148], [0.3, 196], [1, 218]));
  const doorWidth = pitch * 0.62;
  const doorHeight = height * 0.72;
  for (const k of [1, 3])
    rect(
      left + pitch * (k + 0.5) + pitch * 0.5 - doorWidth * 0.35,
      bottom - doorHeight * 0.94,
      doorWidth * 0.7,
      doorHeight * 0.62,
      stone(168),
    );
  rect(
    x - doorWidth / 2 - 3 * scale,
    bottom - doorHeight - 3 * scale,
    doorWidth + 6 * scale,
    doorHeight + 3 * scale,
    stone(226),
  );
  rect(
    x - doorWidth / 2,
    bottom - doorHeight,
    doorWidth,
    doorHeight,
    fade(0, bottom - doorHeight, 0, bottom, [0, dark ? 92 : 104], [1, dark ? 120 : 138]),
  );
}

function column(
  { context, stone, rect, fade },
  { left, pitch, shaftWidth, scale, top, bottom, height },
  i,
) {
  const center = left + pitch * (i + 0.5);
  const edge = center - shaftWidth / 2;
  const cap = 6 * scale;
  const base = 5 * scale;
  context.globalAlpha = 0.14;
  rect(edge + shaftWidth, top, shaftWidth * 0.45, height, stone(120));
  context.globalAlpha = 1;
  rect(
    edge,
    top + cap,
    shaftWidth,
    height - cap,
    fade(edge, 0, edge + shaftWidth, 0, [0, 204], [0.12, 244], [0.32, 253], [0.7, 224], [1, 164]),
  );
  context.globalAlpha = 0.5;
  for (const flute of [0.24, 0.42, 0.6, 0.78])
    rect(
      edge + shaftWidth * flute - 0.4,
      top + cap + 3 * scale,
      0.9,
      height - cap - base - 5 * scale,
      stone(176),
    );
  context.globalAlpha = 1;
  const shade = context.createLinearGradient(0, top, 0, top + height * 0.2);
  shade.addColorStop(0, 'rgba(0,0,0,.28)');
  shade.addColorStop(1, 'rgba(0,0,0,0)');
  rect(edge, top + cap, shaftWidth, height * 0.2, shade);
  for (const side of [-1, 1]) {
    const scrollX = center + side * shaftWidth * 0.5;
    context.fillStyle = stone(236);
    context.beginPath();
    context.arc(scrollX, top + cap * 0.75, 3.7 * scale, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = stone(150);
    context.lineWidth = 0.9;
    context.beginPath();
    context.arc(scrollX, top + cap * 0.75, 2 * scale, 0, 2 * Math.PI);
    context.stroke();
  }
  rect(edge - 3 * scale, top, shaftWidth + 6 * scale, 3 * scale, stone(248));
  rect(edge - 3 * scale, top + 3 * scale - 0.8, shaftWidth + 6 * scale, 0.8, stone(160));
  rect(edge - 2 * scale, bottom - base, shaftWidth + 4 * scale, base * 0.5, stone(240));
  rect(edge - 3.5 * scale, bottom - base * 0.5, shaftWidth + 7 * scale, base * 0.5, stone(214));
  rect(edge - 3.5 * scale, bottom - 1, shaftWidth + 7 * scale, 1, stone(160));
}

function inscription({ context, stone, rect, slab }, { x, top, left, right, scale, dark }) {
  const arch = 6 * scale;
  const frieze = 17 * scale;
  const cornice = 7 * scale;
  const friezeY = top - arch - frieze;
  const corniceY = friezeY - cornice;
  const over = 13 * scale;
  slab(top - arch, 3 * scale, arch, 248, 220);
  slab(friezeY, 3 * scale, frieze, 240, 228);
  context.font = '600 ' + (12.5 * scale).toFixed(1) + 'px Georgia,"Times New Roman",serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if ('letterSpacing' in context) context.letterSpacing = (3.2 * scale).toFixed(1) + 'px';
  context.fillStyle = stone(dark ? 262 : 255);
  context.fillText('COURTHOUSE', x + 1.6 * scale, friezeY + frieze * 0.53 + 0.9);
  context.fillStyle = stone(dark ? 96 : 92);
  context.fillText('COURTHOUSE', x + 1.6 * scale, friezeY + frieze * 0.53);
  for (
    let carvingX = left - over + 3 * scale;
    carvingX < right + over - 3 * scale;
    carvingX += 6 * scale
  )
    rect(carvingX, corniceY + cornice, 3 * scale, 2.6 * scale, stone(188));
  slab(corniceY, over, cornice, 254, 216);
  return { corniceY, over };
}

function pediment(
  { context, stone, fade, shape },
  { x, width, left, right, scale, phone },
  corniceY,
  over,
) {
  const rise = Math.min(width * 0.235, phone ? PHONE_ROOF_HEIGHT : MAX_ROOF_HEIGHT);
  const peak = corniceY - rise;
  const rim = 6.5 * scale;
  const extension = over + 2 * scale;
  shape(
    [
      [left - extension, corniceY],
      [x, peak],
      [right + extension, corniceY],
    ],
    fade(0, peak, 0, corniceY, [0, 254], [1, 226]),
  );
  shape(
    [
      [left - extension, corniceY],
      [left - extension + rim * 3.4, corniceY],
      [x, peak + rim * 1.25],
      [right + extension - rim * 3.4, corniceY],
      [right + extension, corniceY],
      [x, peak],
    ],
    fade(left, 0, right, 0, [0, 252], [0.5, 246], [1, 206]),
  );
  shape(
    [
      [left - extension + rim * 3.8, corniceY - 1],
      [x, peak + rim * 1.5],
      [right + extension - rim * 3.8, corniceY - 1],
    ],
    fade(0, peak, 0, corniceY, [0, 176], [1, 206]),
  );
  context.strokeStyle = stone(150);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(left - extension, corniceY);
  context.lineTo(x, peak);
  context.lineTo(right + extension, corniceY);
  context.stroke();
  return { rise, peak, rim, corniceY };
}

function scales({ context, stone }, { x, scale, dark }, { rise, peak, rim, corniceY }) {
  const baseY = corniceY - 3 * scale;
  const postY = peak + rim * 1.5 + rise * 0.2;
  const arm = rise * 0.52;
  const pan = rise * 0.17;
  const beamY = postY + rise * 0.08;
  const drop = rise * 0.3;
  for (const [offset, brightness] of [
    [1, dark ? 80 : 128],
    [0, dark ? 250 : 252],
  ]) {
    context.fillStyle = stone(brightness);
    context.strokeStyle = context.fillStyle;
    context.lineWidth = Math.max(1.3, 2 * scale);
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x + offset, postY + offset);
    context.lineTo(x + offset, baseY + offset - 1);
    context.moveTo(x - arm + offset, beamY + offset);
    context.lineTo(x + arm + offset, beamY + offset);
    context.moveTo(x - pan * 1.1 + offset, baseY + offset - 1);
    context.lineTo(x + pan * 1.1 + offset, baseY + offset - 1);
    context.stroke();
    context.lineWidth = Math.max(0.8, 1.1 * scale);
    for (const side of [-1, 1]) {
      const panX = x + side * arm + offset;
      const panY = beamY + drop + offset;
      context.beginPath();
      context.moveTo(panX - pan, panY);
      context.lineTo(panX, beamY + offset);
      context.lineTo(panX + pan, panY);
      context.stroke();
      context.beginPath();
      context.arc(panX, panY, pan, 0, Math.PI);
      context.fill();
    }
  }
}

export function facade(context, court, phone, dark, foreground) {
  const { x, y, width, height } = court;
  const scale = phone ? 0.62 : Math.min(1, width / 190);
  const pitch = width / COLUMNS;
  const shaftWidth = pitch * 0.46;
  const left = x - width / 2;
  const right = x + width / 2;
  const top = y - height / 2;
  const bottom = y + height / 2;
  const dimensions = {
    x,
    width,
    height,
    left,
    right,
    top,
    bottom,
    pitch,
    shaftWidth,
    scale,
    phone,
    dark,
  };
  const tools = { context, ...masonry(context, left, width, dark) };
  if (!foreground) {
    wall(tools, dimensions);
    return;
  }
  for (let i = 0; i < COLUMNS; i++) column(tools, dimensions, i);
  const { corniceY, over } = inscription(tools, dimensions);
  const roof = pediment(tools, dimensions, corniceY, over);
  scales(tools, dimensions, roof);
  for (let k = 0; k < STEPS; k++)
    tools.slab(
      bottom + k * 4.6 * scale,
      (3 + k * 6.5) * scale,
      4.6 * scale + 0.3,
      252 - k * 2,
      218 - k * 3,
    );
}
