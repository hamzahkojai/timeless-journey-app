/** A book on its way from the shelf to its own screen. The shelf's copy flies, and the 3D book takes over where it lands. */
export interface Flight { /** The copy has landed. */ landed: Promise<void>; land: () => void; /** The 3D book lies ready underneath. */ shown: Promise<void>; show: () => void; /** The elastic is off, so the book can open. */ loose: Promise<void>; loosen: () => void }

let now: Flight | undefined;
export const flight = () => now;
export function takeOff(): Flight {
  let land!: () => void, show!: () => void, loosen!: () => void;
  const landed = new Promise<void>((ok) => { land = ok; }), shown = new Promise<void>((ok) => { show = ok; }), loose = new Promise<void>((ok) => { loosen = ok; });
  return (now = { landed, land, shown, show, loose, loosen });
}
export const arrive = () => { now = undefined; };
export const within = (p: Promise<unknown>, ms: number) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);
