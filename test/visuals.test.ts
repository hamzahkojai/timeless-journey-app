import { expect, test } from 'vitest';
import { faceOf, visuals } from '../src/lib/store';
import type { Entry, Media } from '../src/lib/types';

const pic = (id: string, kind: Media['kind'] = 'image'): Media => ({ id, kind, file: id + '.jpg', thumb: `t_${id}.jpg` });
const entry = (media: Media[], links: (Media | undefined)[]): Entry => ({ id: 'e', bookId: 'b', at: 0, text: '', media, songs: [], links: links.map((m, i) => ({ url: `https://a.my/${i}`, media: m })), tags: [], stickers: [], createdAt: 0, updatedAt: 0 });

test('an entry without photos wears the pictures of its links', () => {
  expect(visuals(entry([], [undefined, pic('car')])).map((m) => m.id)).toEqual(['car']);
  expect(visuals(entry([pic('voice', 'audio')], [pic('car')])).map((m) => m.id)).toEqual(['car']);
  expect(visuals(entry([pic('mine')], [pic('car')])).map((m) => m.id)).toEqual(['mine']);
  expect(faceOf([entry([], [pic('car')]), entry([pic('mine')], [])])?.id).toBe('mine');
  expect(faceOf([entry([], [undefined])])).toBeUndefined();
});
