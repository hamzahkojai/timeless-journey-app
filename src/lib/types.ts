export type Kind = 'image' | 'video' | 'audio';

export interface Media {
  id: string;
  kind: Kind;
  file: string;
  thumb?: string;
  /** A smaller copy for the screen, when the original is huge or in a format the WebView can't show. */
  view?: string;
  w?: number;
  h?: number;
  duration?: number;
  name?: string;
  title?: string;
  artist?: string;
  size?: number;
  at?: number;
  lat?: number;
  lon?: number;
}

export type SongLook = 'compact' | 'wash' | 'album' | 'vinyl' | 'cd' | 'tape';

export interface Song {
  title: string;
  artist?: string;
  art?: string;
  preview?: string;
  url?: string;
  media?: Media;
  look?: SongLook;
  /** Seconds to skip, so it opens on the best part. */
  start?: number;
}

export interface Link {
  url: string;
  title?: string;
  /** The picture of the page. */
  media?: Media;
  /** The times its picture was looked for and not found. */
  tried?: Tried;
}

export interface Tried {
  n: number;
  at: number;
}

export interface Place {
  lat?: number;
  lon?: number;
  name?: string;
  address?: string;
}

/** Something stuck on a page or a cover. x and y are the centre, as a share of the width and height. */
export interface Placed {
  id: string;
  type: 'art' | 'emoji' | 'photo' | 'text' | 'pack';
  ref: string;
  media?: Media;
  /** A picture that stays on its website, and is shown from there. */
  web?: WebGif;
  shape?: PhotoShape;
  color?: string;
  x: number;
  y: number;
  s: number;
  r: number;
}

export interface WebGif {
  url: string;
  w: number;
  h: number;
  /** A rectangle, not something cut out. */
  flat?: boolean;
}

export type PhotoShape = 'print' | 'circle' | 'heart' | 'stamp' | 'cut';

/** A first time: what it was, and which child's, when it was a child's. */
export interface First {
  face: string;
  name: string;
  kid?: string;
}

export interface Entry {
  id: string;
  bookId: string;
  at: number;
  title?: string;
  text: string;
  prompt?: string;
  media: Media[];
  songs: Song[];
  links: Link[];
  place?: Place;
  mood?: number;
  tags: string[];
  fav?: boolean;
  first?: First;
  stickers: Placed[];
  /** How many times the book was asked for other stickers on these pages. */
  deco?: number;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface Cover {
  color: string;
  /** Used when there is no style. */
  pattern: string;
  /** A ready-made cover, by its key in skins.ts. */
  style?: string;
  photo?: Media;
  items: Placed[];
}

/** Which stickers a book puts in the empty places of its pages. */
export interface Deco {
  /** Ids from deco.ts. */
  themes?: string[];
  /** From none (0) to many (3). */
  much?: number;
}

export interface Book {
  id: string;
  name: string;
  cover: Cover;
  deco?: Deco;
  createdAt: number;
  updatedAt: number;
}

/** How a book shows its entries. */
export type Layout = 'pages' | 'cards' | 'line' | 'rows' | 'tiles';

export interface Settings {
  name: string;
  theme: 'dark' | 'light' | 'auto';
  font: 'sans' | 'serif' | 'hand';
  autoPlace: boolean;
  /** Once a day at `hour` and `minute`, or `every` so many hours between `from` and `until` (minutes after midnight). */
  reminder: { on: boolean; hour: number; minute: number; every?: number; from?: number; until?: number; allNight?: boolean };
  pin?: { salt: string; hash: string; finger: boolean };
  myPrompts: string[];
  myStickers: Media[];
  /** The writer's own key for the GIF search, when the app came without one. */
  gifKey?: string;
  songLook?: SongLook;
  /** Which question is up, and the day it came up. */
  asked?: { turn: number; day: string };
  /** Question packs that are left out of the daily question. */
  packsOff?: string[];
  layout?: Layout;
  palette?: string;
  /** A photo behind everything. `blur` goes from 0 to 1. */
  wall?: { photo: Media; blur: number };
  /** Ready-made folders that were deleted, and must not come back by themselves. */
  foldersOff?: string[];
  /** The family, whose ages are on the first screen. `birth` is a day, as YYYY-MM-DD. */
  kids?: Kid[];
  /** With a PIN on, photos stay off the home screen unless this says otherwise. */
  widgetPhotos?: boolean;
  /** Shopee's logo was taken off the links that had it as their picture. */
  logosShed?: boolean;
  /** False when photos from this day in other years stay off the home screen. */
  throwback?: boolean;
  /** Old photos that must not come up again, by their id. */
  oldOff?: string[];
  lastBackup?: number;
  welcomed?: boolean;
  /** The last version opened on this phone, so an update can say it arrived. */
  seen?: string;
}

export interface Kid {
  id: string;
  name: string;
  birth: string;
}

export interface Folder {
  id: string;
  name: string;
  face: string;
  color: string;
  /** Things with one of these words belong here. */
  words: string[];
  createdAt: number;
  updatedAt: number;
}

/** Something kept for later: a link, a photo or a note. */
export interface Item {
  id: string;
  folderId: string;
  kind: 'link' | 'photo' | 'note';
  url?: string;
  title?: string;
  note?: string;
  /** The photo itself, or the picture of a link. */
  media?: Media;
  tried?: Tried;
  /** Put in its folder by hand. Such items teach the app where the next ones go. */
  placed?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** A letter that stays shut until its day. */
export interface Letter {
  id: string;
  to: string;
  text: string;
  media: Media[];
  /** The day it can be opened, as YYYY-MM-DD. */
  day: string;
  sealedAt?: number;
  openedAt?: number;
  /** The entry it became, if it was put in the journal. */
  entryId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Draft {
  entry: Entry;
  isNew: boolean;
}
