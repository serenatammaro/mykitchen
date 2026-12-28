import { parseQuickAdd, splitSegments } from '../quickAdd';

const today = '2026-12-28'; // Monday
const parse = (s: string) => parseQuickAdd(s, { today });
const flag = (d: { flags: { field: string; reason: string }[] }, field: string) => d.flags.find((f) => f.field === field)?.reason;

describe('quick-add parser — Italian', () => {
  it('parses quantity, name, date and location in one item', () => {
    const [d, ...rest] = parse('Due yogurt bianchi, scadenza 15 gennaio, in frigo');
    expect(rest).toHaveLength(0);
    expect(d).toMatchObject({ name: 'Yogurt bianchi', quantity: 2, unit: 'pcs', location: 'fridge', expiryDate: '2027-01-15', dateType: 'estimated' });
    expect(flag(d, 'expiry')).toBe('inferred'); // year not spoken
  });
  it('handles mezzo chilo and freezer', () => {
    const [d] = parse('Mezzo chilo di macinato in freezer');
    expect(d).toMatchObject({ name: 'Macinato', quantity: 0.5, unit: 'kg', location: 'freezer' });
  });
  it('converts etti to grams', () => {
    expect(parse('due etti di prosciutto cotto in frigo')[0]).toMatchObject({ name: 'Prosciutto cotto', quantity: 200, unit: 'g' });
    expect(parse('un etto di salame')[0]).toMatchObject({ quantity: 100, unit: 'g', name: 'Salame' });
  });
  it('recognises date type phrases', () => {
    expect(parse('latte da consumarsi entro il 2/1/2027')[0]).toMatchObject({ name: 'Latte', dateType: 'use_by', expiryDate: '2027-01-02' });
    expect(parse('biscotti da consumarsi preferibilmente entro 03/2027 in dispensa')[0]).toMatchObject({
      name: 'Biscotti', dateType: 'best_before', expiryDate: '2027-03-31', location: 'pantry',
    });
  });
  it('resolves relative dates', () => {
    expect(parse('mozzarella scade domani')[0].expiryDate).toBe('2026-12-29');
    expect(parse('ricotta scade dopodomani')[0].expiryDate).toBe('2026-12-30');
    expect(parse('pollo tra tre giorni')[0].expiryDate).toBe('2026-12-31');
    expect(parse('lasagna avanzata entro giovedì')[0]).toMatchObject({ name: 'Lasagna avanzata', expiryDate: '2026-12-31' });
    expect(parse('pane scade lunedì')[0].expiryDate).toBe('2027-01-04'); // said on a Monday → next week
  });
  it('detects opened status', () => {
    expect(parse('passata aperta in frigo')[0]).toMatchObject({ name: 'Passata', opened: true, location: 'fridge' });
  });
  it('splits several items and applies a final location to all of them', () => {
    const ds = parse('latte, due mele e mezzo chilo di pasta in dispensa');
    expect(ds.map((d) => [d.name, d.quantity, d.unit])).toEqual([
      ['Latte', 1, 'pcs'],
      ['Mele', 2, 'pcs'],
      ['Pasta', 0.5, 'kg'],
    ]);
    expect(ds.every((d) => d.location === 'pantry')).toBe(true);
    expect(flag(ds[0], 'location')).toBe('assumed');
    expect(flag(ds[0], 'quantity')).toBe('assumed');
  });
  it('applies a leading location to all items', () => {
    const ds = parse('in frigo: latte, burro');
    expect(ds.map((d) => [d.name, d.location])).toEqual([['Latte', 'fridge'], ['Burro', 'fridge']]);
    expect(flag(ds[1], 'location')).toBeUndefined();
  });
  it('does not split product names containing "e"', () => {
    expect(parse('sale e pepe')).toHaveLength(1);
  });
});

describe('quick-add parser — English', () => {
  it('parses the spec examples', () => {
    expect(parse('Two white yoghurts, expiry 15 January, in the fridge')[0]).toMatchObject({
      name: 'White yoghurts', quantity: 2, location: 'fridge', expiryDate: '2027-01-15',
    });
    expect(parse('Half a kilo of minced meat in the freezer')[0]).toMatchObject({ name: 'Minced meat', quantity: 0.5, unit: 'kg', location: 'freezer' });
    expect(parse('Leftover lasagne, eat by Thursday')[0]).toMatchObject({ name: 'Leftover lasagne', expiryDate: '2026-12-31', dateType: 'estimated' });
  });
  it('splits "milk, two apples and half a kilo of pasta"', () => {
    const ds = parse('milk, two apples and half a kilo of pasta');
    expect(ds.map((d) => d.name)).toEqual(['Milk', 'Apples', 'Pasta']);
    expect(ds[2]).toMatchObject({ quantity: 0.5, unit: 'kg' });
  });
  it('handles glued units and trailing quantities', () => {
    expect(parse('500g spaghetti')[0]).toMatchObject({ name: 'Spaghetti', quantity: 500, unit: 'g' });
    expect(parse('orange juice 1.5 l')[0]).toMatchObject({ name: 'Orange juice', quantity: 1.5, unit: 'l' });
    expect(parse('a dozen eggs')[0]).toMatchObject({ name: 'Eggs', quantity: 12 });
    expect(parse('3 cans of tomatoes')[0]).toMatchObject({ name: 'Tomatoes', quantity: 3, unit: 'can' });
  });
  it('recognises use by / best before', () => {
    expect(parse('salmon use by 30/12/2026')[0]).toMatchObject({ name: 'Salmon', dateType: 'use_by', expiryDate: '2026-12-30' });
    expect(parse('crackers best before 05/2027')[0]).toMatchObject({ dateType: 'best_before', expiryDate: '2027-05-31' });
  });
  it('never invents a date', () => {
    const [d] = parse('2 avocados');
    expect(d.expiryDate).toBeNull();
    expect(d.dateType).toBe('unknown');
    expect(flag(d, 'expiry')).toBe('missing');
    expect(flag(d, 'location')).toBe('missing');
  });
  it('flags ambiguous numeric dates', () => {
    expect(flag(parse('ham 05/06/2027')[0], 'expiry')).toBe('ambiguous');
  });
});

describe('segment splitting', () => {
  it('splits on commas, semicolons, new lines and "and" before a quantity', () => {
    expect(splitSegments('milk; bread\neggs, 2 apples and 3 pears')).toEqual(['milk', 'bread', 'eggs', '2 apples', '3 pears']);
    expect(splitSegments('mac and cheese')).toEqual(['mac and cheese']);
  });
});
