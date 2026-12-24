/**
 * The notes written on the elephant. One wide sheet of text wraps round it in
 * rows, and a second small sheet remembers which note each patch belongs to, so
 * any note can be highlighted without drawing the text again.
 */
export const ROWS = 40;
export const ROW_HEIGHT = 0.083;
const SHEET_PIXELS = 2048;
const ROW_PIXELS = SHEET_PIXELS / ROWS;
export const SHEET_WIDTH = (SHEET_PIXELS / ROW_PIXELS) * ROW_HEIGHT;
export const NOTE_CELLS = 512;

export type Sheet = { canvas: HTMLCanvasElement; notes: Uint8Array };

/** Lays every note out in rows until the sheet is full, never twice in a row. */
export function writeSheet(notes: readonly string[], font: string): Sheet {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SHEET_PIXELS;
  const pen = canvas.getContext("2d")!;
  const owners = new Uint8Array(NOTE_CELLS * ROWS);
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, SHEET_PIXELS, SHEET_PIXELS);
  pen.fillStyle = "#fff";
  pen.font = `600 ${ROW_PIXELS * 0.74}px ${font}`;
  pen.textBaseline = "alphabetic";
  const gap = pen.measureText("   ").width;
  const widths = notes.map((note) => pen.measureText(note).width);
  const shortest = Math.min(...widths) + gap;
  let next = 0;
  for (let row = 0; row < ROWS; row++) {
    const baseline = (row + 0.76) * ROW_PIXELS;
    // Fill the row, then share the slack between the gaps so it wraps exactly.
    const line: { index: number; width: number }[] = [];
    let used = 0;
    while (true) {
      const room = SHEET_PIXELS - used - gap * (line.length + 1);
      let index = next % notes.length;
      if (widths[index] > room - shortest) {
        // Last place in the row: whichever unused note leaves the least space.
        index = widths.reduce((best, width, i) =>
          width <= room && !line.some((other) => other.index === i) && (best < 0 || width > widths[best]) ? i : best, -1);
        if (index < 0) break;
        line.push({ index, width: widths[index] });
        used += widths[index];
        break;
      }
      line.push({ index, width: widths[index] });
      used += widths[index];
      next++;
    }
    const space = (SHEET_PIXELS - used) / line.length;
    let x = -((row * 677) % 900);
    for (const { index, width } of line) {
      for (const shift of [0, SHEET_PIXELS]) {
        pen.fillText(notes[index], x + shift, baseline);
        const from = Math.max(0, Math.round(((x + shift - gap / 2) / SHEET_PIXELS) * NOTE_CELLS));
        const to = Math.min(NOTE_CELLS, Math.round(((x + shift + width + gap / 2) / SHEET_PIXELS) * NOTE_CELLS));
        for (let cell = from; cell < to; cell++) owners[(ROWS - 1 - row) * NOTE_CELLS + cell] = index + 1;
      }
      x += width + space;
    }
  }
  return { canvas, notes: owners };
}

/** Where the visitor's note goes: left, bottom, width and height at rest. */
export const LABEL_BOX = [-0.29, 1.2, 0.88, 0.88] as const;
const LABEL_PIXELS = 1024;

function wrap(pen: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && pen.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/**
 * Red is ink, green is highlighter, blue is the order things get written in,
 * and alpha clears the older notes underneath.
 */
export function writeLabel(canvas: HTMLCanvasElement, note: string | null, font: string) {
  canvas.width = canvas.height = LABEL_PIXELS;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  const width = LABEL_PIXELS - 40;
  let size = 128;
  let text: string[] = [];
  do {
    size *= 0.93;
    pen.font = `700 ${size}px ${font}`;
    text = wrap(pen, note ?? "Nothing here yet.", width);
  } while (size > 20 && (text.length * size * 1.2 > LABEL_PIXELS * 0.94 || text.some((line) => pen.measureText(line).width > width)));
  const height = size * 1.2;
  const top = (LABEL_PIXELS - text.length * height) / 2;
  const picture = pen.createImageData(LABEL_PIXELS, LABEL_PIXELS);
  pen.clearRect(0, 0, LABEL_PIXELS, LABEL_PIXELS);
  pen.fillStyle = "#fff";
  text.forEach((line, i) => pen.fillText(line, 20, top + i * height + size * 0.92));
  const ink = pen.getImageData(0, 0, LABEL_PIXELS, LABEL_PIXELS).data;
  const widths = text.map((line) => pen.measureText(line).width + 40);
  const total = widths.reduce((sum, width) => sum + width, 0);
  for (let y = 0; y < LABEL_PIXELS; y++) {
    const line = Math.floor((y - top) / height);
    const inside = line >= 0 && line < text.length;
    const before = widths.slice(0, Math.max(line, 0)).reduce((sum, width) => sum + width, 0);
    for (let x = 0; x < LABEL_PIXELS; x++) {
      const at = (y * LABEL_PIXELS + x) * 4;
      picture.data[at] = ink[at + 3];
      picture.data[at + 1] = inside && x < widths[line] ? 255 : 0;
      picture.data[at + 2] = inside ? ((before + x) / total) * 250 : 0;
      picture.data[at + 3] = !note || (y > top - height * 0.35 && y < LABEL_PIXELS - top + height * 0.35) ? 255 : 0;
    }
  }
  return picture;
}
