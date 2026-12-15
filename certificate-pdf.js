import "./assets/vendor/pdfkit.min.js";

async function loadAsset(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error("Could not load certificate artwork or fonts");
  return response.arrayBuffer();
}

const fonts = {
  "instrument-serif": '"Instrument Serif", Georgia, serif',
  "instrument-serif-italic": '"Instrument Serif", Georgia, serif',
  "dm-sans": '"DM Sans", sans-serif',
  "gsat-mono": '"IBM Plex Mono", monospace'
};

// Use the browser's font fallback and shaping for names outside the bundled
// Latin fonts. Draw only the affected text, at print resolution.
async function drawFallback(pdf, text, font, size, color, centerY, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 3;
  canvas.height = height * 3;
  const context = canvas.getContext("2d");
  context.scale(3, 3);
  const style = font.endsWith("italic") ? "italic" : "normal";
  await document.fonts.load(`${style} ${size}px ${fonts[font]}`, text);
  const graphemes = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter().segment(text), item => item.segment)
    : Array.from(text);

  let lines;
  do {
    context.font = `${style} ${size}px ${fonts[font]}`;
    lines = [""];
    for (const char of graphemes) {
      const line = lines[lines.length - 1] + char;
      if (context.measureText(line).width > width - 12) lines.push(char);
      else lines[lines.length - 1] = line;
    }
    if (lines.length * size * 1.4 <= height) break;
    size--;
  } while (size > 1);

  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  lines.forEach((line, i) => {
    context.fillText(line, width / 2, height / 2 + (i - (lines.length - 1) / 2) * size * 1.4);
  });
  pdf.image(canvas.toDataURL(), (pdf.page.width - width) / 2, centerY - height / 2, { width });
}

async function drawCertificate(pdf, nomination, release, disclaimer) {
  const display = "instrument-serif";
  const sans = "dm-sans";
  const mono = "gsat-mono";
  const wine = "#511e2d";
  const muted = "#735b58";
  const center = pdf.page.width / 2;

  // Each block fits within its own band on a single landscape A4 page.
  async function block(value, font, size, color, centerY, width, height, spacing = 0) {
    const text = value.trim().replace(/\s+/g, " ").normalize();
    pdf.font(font);
    if (Array.from(text).some(char => !pdf._font.font.hasGlyphForCodePoint(char.codePointAt(0)))) {
      return drawFallback(pdf, text, font, size, color, centerY, width, height);
    }
    const options = { width, align: "center", characterSpacing: spacing };
    while (size > 1 && pdf.fontSize(size).heightOfString(text, options) > height) size--;
    const top = centerY - pdf.heightOfString(text, options) / 2;
    pdf.fillColor(color).text(text, center - width / 2, top, options);
  }

  function rule(y) {
    pdf.moveTo(center - 268, y).lineTo(center + 268, y).lineWidth(0.6).stroke("#c3ab88");
  }

  await block("You’ve Been Nominated for Therapy", display, 55, "#352225", 145, 720, 74, -0.55);
  await block("RECOMMENDED TO", mono, 12, wine, 219, 500, 20, 1.1);
  await block(nomination.recipient, "instrument-serif-italic", 84, "#7a293c", 279, 710, 112);
  if (nomination.area) {
    await block("Someone in your life thinks you could benefit from seeing a licensed therapist.",
      sans, 17, muted, 359, 330, 46);
    rule(397);
    await block("SUGGESTED AREA OF IMPROVEMENT", mono, 12, wine, 418, 510, 20, 1.1);
    await block(nomination.area, display, 29, "#402b28", 448, 660, 40);
  } else {
    await block("Nominated by " + nomination.sender, sans, 16, muted, 352, 680, 41);
    rule(380);
    await block(nomination.message, display, 25, "#402b28", 427, 665, 86);
  }
  rule(479);
  await block(`${release.title} by ${release.artist}`, display, 21, wine, 501, 610, 29);
  await block(disclaimer, sans, 9, muted, 535, 600, 32);
}

export async function createCertificatePdf(nomination, release, disclaimer) {
  const pdf = new PDFDocument({
    size: "A4", layout: "landscape", margin: 0, font: null,
    info: { Title: "Good Songs Are Therapy · Nomination Certificate", Author: release.artist }
  });
  const [paper, ...faces] = await Promise.all([
    loadAsset("assets/certificate-paper.jpg"),
    ...Object.keys(fonts).map(font => loadAsset(`assets/fonts/pdf/${font}.ttf`))
  ]);
  Object.keys(fonts).forEach((font, i) => pdf.registerFont(font, faces[i]));
  pdf.image(paper, 0, 0, { width: pdf.page.width, height: pdf.page.height });
  await drawCertificate(pdf, nomination, release, disclaimer);

  const chunks = [];
  pdf.end();
  for await (const chunk of pdf) chunks.push(chunk);
  return new Blob(chunks, { type: "application/pdf" });
}
