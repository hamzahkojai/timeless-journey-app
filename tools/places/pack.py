"""Makes src/assets/places.zst, the place names the app can look up without internet.

    pip install pyarrow zstandard
    python tools/places/pack.py 2026-12-16.0

The names come from the places of Overture Maps (overturemaps.org), read straight from its public bucket.
Overture keeps only its last releases, so give a recent one. The layout of the file is read in src/lib/places.ts.
"""
import collections
import re
import struct
import sys
import unicodedata
from pathlib import Path

import pyarrow.dataset as ds
import pyarrow.fs as fs
import zstandard

OUT = Path(__file__).parents[2] / 'src/assets/places.zst'
SOUTH, WEST, NORTH, EAST = 0.8, 99.5, 7.5, 119.4
CELL = 0.02  # degrees, about 2.2 km. A place is one of 256 steps inside its cell, so within 9 m.

# In the order of KINDS in src/lib/places.ts: how sure Overture has to be that the place exists, and its categories.
KINDS = [
    ('mall', .5, 'shopping_mall department_store market farmers_market superstore'),
    ('food', .8, 'restaurant cafe casual_eatery coffee_shop food_truck_stand fast_food_restaurant food_court food_and_drink non_alcoholic_beverage_venue smoothie_juice_bar food_and_beverage_store'),
    ('nature', .6, 'park beach river lake mountain national_park nature_reserve waterfall garden recreational_trail_or_path campground hot_springs forest geographic_entities land_feature island lighthouse playground'),
    ('fun', .7, 'stadium_arena museum amusement_park zoo aquarium movie_theater art_gallery theatre_venue cultural_center arcade golf_course swimming_pool sport_court sport_field sport_or_fitness_facility gym event_venue animal_attraction amusement_attraction science_attraction planetarium skating_rink skate_park sports_and_recreation arts_and_entertainment performing_arts_venue fairgrounds public_plaza monument memorial_site fort castle sculpture_statue library community_center farm'),
    ('stay', .8, 'hotel resort bed_and_breakfast inn condominium'),
    ('pray', .6, 'muslim_place_of_worship christian_place_of_worship buddhist_place_of_worship hindu_place_of_worship place_of_worship'),
    ('health', .75, 'hospital outpatient_care_facility primary_care_or_general_clinic pharmacy_and_drug_store dental_clinic health_care emergency_department pediatric_clinic'),
    ('school', .75, 'college_university elementary_school high_school middle_school preschool campus_building education'),
    ('travel', .7, 'airport train_station public_transit_facility_or_service gas_station fueling_station pier bridge marina'),
    ('office', .75, 'government_office police_station courthouse bank_or_credit_union embassy fire_station'),
    ('shop', .85, 'convenience_store electronics_store fashion_and_apparel_store hardware_home_and_garden_store sporting_goods_store toys_and_games_store books_music_and_video_store specialty_store warehouse_club_store animal_and_pet_store flowers_and_gifts_store personal_care_and_beauty_store shopping office_supply_store discount_store arts_crafts_and_hobby_store'),
]
KIND = {c: i for i, (_, _, cats) in enumerate(KINDS) for c in cats.split()}
BIG = 64  # Added to the kind of a mall that other places name themselves after.
GENERIC = {'mall', 'shopping', 'centre', 'center', 'complex', 'kompleks', 'the', 'plaza', 'pasar', 'pasaraya', 'supermarket', 'hypermarket', 'market', 'store', 'sdn', 'bhd', 'membeli', 'belah', 'pusat', 'malam', 'pagi', 'tani', 'bazaar', 'bazar', 'taman', 'bandar', 'jalan', 'kampung', 'city', 'square', 'point', 'shop', 'kedai', 'medan', 'selera', 'mini', 'mart', 'fashion', 'malaysia', 'and'}


def read(release):
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
    d = ds.dataset(f'overturemaps-us-west-2/release/{release}/theme=places/type=place/', filesystem=s3, format='parquet')
    box = lambda k: ds.field('bbox', k)
    here = (box('xmin') > WEST) & (box('xmin') < EAST) & (box('ymin') > SOUTH) & (box('ymin') < NORTH)
    t = d.to_table(columns=['names', 'basic_category', 'confidence', 'addresses', 'bbox', 'operating_status'], filter=here)
    for b in t.to_batches(5000):
        yield from b.to_pylist()


def clean(s):
    s = ''.join(c for c in s if unicodedata.category(c) != 'So' and unicodedata.category(c)[0] != 'C')
    return re.sub(r'\s+', ' ', s).strip(' -|,')


def town_of(address):
    if address['country'] == 'SG':
        return 'Singapore'
    town = clean((address['locality'] or '').split(',')[0]).replace('Bandar Kuala Lumpur', 'Kuala Lumpur')
    return town.title() if re.fullmatch(r"[A-Za-z' ]{3,28}", town) else ''


def near(rows, by, r, reach=250):
    """The places within `reach` metres."""
    y, x = int(r['lat'] / .003), int(r['lon'] / .003)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            for o in by.get((y + dy, x + dx), ()):
                if o is not r and ((o['lat'] - r['lat']) ** 2 + (o['lon'] - r['lon']) ** 2) ** .5 * 111_000 < reach:
                    yield o


def main(release):
    rows, others, seen = [], [], set()
    for p in read(release):
        a = (p['addresses'] or [None])[0]
        if not a or a['country'] not in ('MY', 'SG', 'BN') or p['operating_status'] == 'permanently_closed':
            continue
        r = {'name': clean(p['names']['primary']), 'lat': p['bbox']['ymin'], 'lon': p['bbox']['xmin'], 'town': town_of(a), 'sure': p['confidence'], 'mall': p['basic_category'] in ('shopping_mall', 'department_store')}
        if not 2 <= len(r['name']) <= 48:
            continue
        others.append(r)
        k = KIND.get(p['basic_category'])
        # Places over the border are kept only when they are well known.
        if k is None or p['confidence'] < KINDS[k][1] + (0 if a['country'] == 'MY' else .08):
            continue
        same = (r['name'].lower(), round(r['lat'], 2), round(r['lon'], 2))
        if same in seen:
            continue
        seen.add(same)
        r['kind'] = k
        rows.append(r)

    by = collections.defaultdict(list)
    for r in others:
        by[int(r['lat'] / .003), int(r['lon'] / .003)].append(r)
    big = []
    for r in rows:
        # Shops name themselves after their neighbourhood too, and a night market is there one evening a week.
        if not r['mall'] or r['sure'] < .75 or re.match(r'(pasar|bandar|kg|kampung|taman|the store)\b', r['name'], re.I):
            continue
        own = [w for w in re.findall(r'\w+', r['name'].lower()) if w not in GENERIC and len(w) > 2]
        if not own or len(r['name']) > 32 or all(w in r['town'].lower() for w in own):
            continue
        named = sum(1 for o in near(others, by, r) if all(w in o['name'].lower() for w in own))
        if named >= 4:
            r['kind'] += BIG
            big.append((named, r['name'], r['town']))

    cells = collections.defaultdict(list)
    for r in rows:
        cells[int((r['lat'] - SOUTH) / CELL), int((r['lon'] - WEST) / CELL)].append(r)
    said = {at: collections.Counter(r['town'] for r in inside if r['town']) for at, inside in cells.items()}
    towns, index = [''], {'': 0}
    head, ys, xs, kinds, own, names = [], bytearray(), bytearray(), bytearray(), [], []
    for (y, x), inside in sorted(cells.items()):
        head.append((y, x, len(inside)))
        here = sum((said.get((y + dy, x + dx), collections.Counter()) for dy in (-1, 0, 1) for dx in (-1, 0, 1)), collections.Counter())
        usual = (said[y, x] or here).most_common(1)
        usual = usual[0][0] if usual else ''
        for r in sorted(inside, key=lambda r: r['name']):
            ys.append(int(((r['lat'] - SOUTH) / CELL - y) * 256))
            xs.append(int(((r['lon'] - WEST) / CELL - x) * 256))
            kinds.append(r['kind'])
            names.append(r['name'])
            # Some addresses name a town far away. A town is believed when enough of the neighbours name it too.
            town = r['town'] if r['town'] and here[r['town']] >= .08 * here.total() else usual
            if town not in index:
                index[town] = len(towns)
                towns.append(town)
            own.append(index[town])
    columns = b''.join(struct.pack(f'<{len(head)}H', *c) for c in zip(*head))
    text = '\n'.join(towns).encode() + b'\0' + '\n'.join(names).encode()
    raw = struct.pack('<2I', len(head), len(names)) + columns + ys + xs + kinds + bytes(t & 255 for t in own) + bytes(t >> 8 for t in own) + text
    OUT.write_bytes(zstandard.ZstdCompressor(level=22).compress(raw))
    print(len(names), 'places,', len(towns), 'towns,', len(raw), 'bytes, packed', OUT.stat().st_size)
    print(len(big), 'malls that shops name themselves after')


main(sys.argv[1])
