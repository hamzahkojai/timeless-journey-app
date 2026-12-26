/** A book on its way from the shelf to its own screen. The shelf's copy flies, and the 3D book takes over where it lands. */
export interface Flight { /** The copy has landed. */ landed: Promise<void>; land: () => void; /** The 3D book lies ready underneath. */ shown: Promise<void>; show: () => void }

let now: Flight | undefined;
export const flight = () => now;
export function takeOff(): Flight {
  let land!: () => void, show!: () => void;
  const landed = new Promise<void>((ok) => { land = ok; }), shown = new Promise<void>((ok) => { show = ok; });
  return (now = { landed, land, shown, show });
}
export const arrive = () => { now = undefined; };
export const within = (p: Promise<unknown>, ms: number) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))]);
