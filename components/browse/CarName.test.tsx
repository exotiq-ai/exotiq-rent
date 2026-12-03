// The two-tone car name (owner decision 2026-12-02, look option A chosen from mockups): the make
// light, the model bold. The rule under test: the words a renter reads never change, only their
// weight, and a name is left in one tone whenever the split would be a guess.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getMockPublicTeamStorefront } from '../../domain/booking/mockService';
import { CarName, splitCarName } from './CarName';

/** The text a renter (and a screen reader) gets from the rendered name. */
const textOf = (name: string, make?: string | null) =>
  renderToStaticMarkup(<CarName name={name} make={make} />).replace(/<[^>]+>/g, '');

describe('splitCarName', () => {
  it('puts a leading year with the make and the rest in the model', () => {
    expect(splitCarName('2023 Ferrari 296 GTB', 'Ferrari')).toEqual({ lead: '2023 Ferrari', model: '296 GTB' });
    expect(splitCarName('1999 Porsche 911 Carrera', 'Porsche')).toEqual({ lead: '1999 Porsche', model: '911 Carrera' });
  });

  it('splits a name that has no year', () => {
    expect(splitCarName('Lamborghini Huracán EVO', 'Lamborghini')).toEqual({ lead: 'Lamborghini', model: 'Huracán EVO' });
  });

  it('keeps a make of two words whole', () => {
    expect(splitCarName('2022 Aston Martin DBX 707', 'Aston Martin')).toEqual({ lead: '2022 Aston Martin', model: 'DBX 707' });
    expect(splitCarName('Rolls-Royce Cullinan', 'Rolls-Royce')).toEqual({ lead: 'Rolls-Royce', model: 'Cullinan' });
  });

  it('matches the make whatever its case and keeps the name as it was written', () => {
    expect(splitCarName('2021 McLaren 720S', 'MCLAREN')).toEqual({ lead: '2021 McLaren', model: '720S' });
    expect(splitCarName('2024 BMW M4', 'bmw')).toEqual({ lead: '2024 BMW', model: 'M4' });
  });

  it('leaves the name in one tone when the make is not its own leading word', () => {
    // "Mercedes" is the start of "Mercedes-AMG", not a word of its own: no guess at the model.
    expect(splitCarName('Mercedes-AMG One', 'Mercedes')).toEqual({ lead: '', model: 'Mercedes-AMG One' });
    expect(splitCarName('2020 The Ferrari', 'Ferrari')).toEqual({ lead: '', model: '2020 The Ferrari' });
    expect(splitCarName('Audi', 'Audi')).toEqual({ lead: '', model: 'Audi' });
    expect(splitCarName('2023 Audi', 'Audi')).toEqual({ lead: '', model: '2023 Audi' });
  });

  it('leaves the name in one tone when there is no make', () => {
    for (const make of [undefined, null, '', '   ']) {
      expect(splitCarName('2023 Ferrari 296 GTB', make)).toEqual({ lead: '', model: '2023 Ferrari 296 GTB' });
    }
  });

  it('does not read a model number as a year', () => {
    // "2002" here is the car, not its year: the make is still found because the name starts with it.
    expect(splitCarName('BMW 2002 Turbo', 'BMW')).toEqual({ lead: 'BMW', model: '2002 Turbo' });
  });
});

describe('<CarName>', () => {
  it('renders the make light and the model in the heading weight', () => {
    expect(renderToStaticMarkup(<CarName name="2023 Ferrari 296 GTB" make="Ferrari" />)).toBe(
      '<span class="font-normal text-faint">2023 Ferrari</span> 296 GTB',
    );
  });

  it('renders a name it cannot split exactly as given, with no extra element', () => {
    expect(renderToStaticMarkup(<CarName name="Mercedes-AMG One" make="Mercedes" />)).toBe('Mercedes-AMG One');
  });

  it('never changes the words of a name', () => {
    const names: [string, string | null][] = [
      ['2023 Ferrari 296 GTB', 'Ferrari'],
      ['Lamborghini Huracán EVO', 'Lamborghini'],
      ['2022 Aston Martin DBX 707', 'Aston Martin'],
      ['Mercedes-AMG One', 'Mercedes'],
      ['2017 Audi S8 Plus', 'audi'],
      ['Some Car', null],
    ];
    for (const [name, make] of names) expect(textOf(name, make)).toBe(name);
  });

  it('never changes the words of any car in the demo fleet', async () => {
    const storefront = await getMockPublicTeamStorefront('desert-exotic-rentals');
    const vehicles = storefront!.vehicles;
    expect(vehicles.length).toBeGreaterThan(0);
    for (const vehicle of vehicles) expect(textOf(vehicle.name, vehicle.make)).toBe(vehicle.name);
  });
});
