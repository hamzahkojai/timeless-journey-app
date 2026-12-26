/** Writes a PDF piece by piece, so a thick book never has to fit in memory. */
export const PAGE = { w: 419.53, h: 595.28 };

export interface Picture { data: Uint8Array; px: number; py: number; x: number; y: number; w: number; h: number }
export interface Said { text: string; x: number; y: number; size: number; w: number }
export interface Leaf {
  /** Fills the page first, as red, green and blue from 0 to 1. */
  paint?: [number, number, number];
  photos: Picture[];
  /** Everything written on the page: colours and how solid each point is, both deflated. */
  ink?: { rgb: Uint8Array; alpha: Uint8Array; px: number; py: number };
  /** The same words unseen, so the book can be searched and copied from. */
  said: Said[];
}

const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const num = (n: number) => String(+n.toFixed(3));
/** What the standard PDF fonts can spell. Anything else is left out of the unseen words. */
const plain = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7e\xa0-\xff]/g, '');
const quote = (s: string) => `(${s.replace(/[\\()]/g, '\\$&')})`;
const wide = (s: string) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;

export async function deflate(data: Uint8Array<ArrayBuffer>) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}

export class Pdf {
  private at = 0;
  private spots: number[] = [];
  private kids: number[] = [];
  private put: (b: Uint8Array) => Promise<void>;

  /** `put` gets the bytes in order. */
  constructor(put: (b: Uint8Array) => Promise<void>) {
    this.put = put;
    // The catalogue, the list of pages and the font come last but are named from the start.
    this.spots.length = 4;
  }
  private async out(b: Uint8Array | string) {
    const bytes = typeof b === 'string' ? latin(b) : b;
    this.at += bytes.length;
    await this.put(bytes);
  }
  private async thing(body: string, data?: Uint8Array, id = this.spots.length) {
    this.spots[id] = this.at;
    await this.out(`${id} 0 obj\n${data ? body.replace(/>>$/, `/Length ${data.length}>>`) : body}\n`);
    if (data) {
      await this.out('stream\n');
      await this.out(data);
      await this.out('\nendstream\n');
    }
    await this.out('endobj\n');
    return id;
  }
  async start() {
    await this.out('%PDF-1.5\n%\xe2\xe3\xcf\xd3\n');
  }
  async page(l: Leaf) {
    const image = (px: number, py: number, rest: string) => `<</Type/XObject/Subtype/Image/Width ${px}/Height ${py}/BitsPerComponent 8${rest}>>`;
    const names: string[] = [];
    let body = l.paint ? `${l.paint.map(num).join(' ')} rg 0 0 ${PAGE.w} ${PAGE.h} re f\n` : '';
    const place = (id: number, x: number, y: number, w: number, h: number) => {
      body += `q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(PAGE.h - y - h)} cm /I${names.length} Do Q\n`;
      names.push(`/I${names.length} ${id} 0 R`);
    };
    for (const p of l.photos) place(await this.thing(image(p.px, p.py, '/ColorSpace/DeviceRGB/Filter/DCTDecode'), p.data), p.x, p.y, p.w, p.h);
    if (l.ink) {
      const mask = await this.thing(image(l.ink.px, l.ink.py, '/ColorSpace/DeviceGray/Filter/FlateDecode'), l.ink.alpha);
      place(await this.thing(image(l.ink.px, l.ink.py, `/ColorSpace/DeviceRGB/Filter/FlateDecode/SMask ${mask} 0 R`), l.ink.rgb), 0, 0, PAGE.w, PAGE.h);
    }
    for (const s of l.said) {
      const text = plain(s.text);
      if (!text.trim()) continue;
      // Helvetica runs about half its size per letter; this stretches it to where the words really are.
      const stretch = Math.min(300, Math.max(30, (s.w / (text.length * s.size * 0.5)) * 100));
      body += `BT 3 Tr /F ${num(s.size)} Tf ${num(stretch)} Tz 1 0 0 1 ${num(s.x)} ${num(PAGE.h - s.y)} Tm ${quote(text)} Tj ET\n`;
    }
    const content = await this.thing('<<>>', latin(body));
    this.kids.push(await this.thing(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE.w} ${PAGE.h}]/Resources<</XObject<<${names.join('')}>>/Font<</F 3 0 R>>>>/Contents ${content} 0 R>>`));
  }
  async end(title: string) {
    await this.thing('<</Type/Catalog/Pages 2 0 R>>', undefined, 1);
    await this.thing(`<</Type/Pages/Count ${this.kids.length}/Kids[${this.kids.map((k) => `${k} 0 R`).join(' ')}]>>`, undefined, 2);
    await this.thing('<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>', undefined, 3);
    const info = await this.thing(`<</Title ${wide(title)}/Creator(Timeless Journey)>>`);
    const from = this.at, n = this.spots.length;
    await this.out(`xref\n0 ${n}\n0000000000 65535 f \n${this.spots.slice(1).map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${n}/Root 1 0 R/Info ${info} 0 R>>\nstartxref\n${from}\n%%EOF\n`);
    return this.at;
  }
}
