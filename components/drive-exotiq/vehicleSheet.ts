import { nameSays } from '@/domain/booking/provenance';
import type { Vehicle } from '@/domain/booking/types';

export type SheetCell = { label: string; value: string };

/**
 * The cells of the car page's ruled sheet (owner decision 2026-12-02, look option B chosen from
 * mockups).
 *
 * A phone shows the year, the rental facts and the car's own figures. A laptop shows what the
 * title above the sheet and the booking card beside the photo do not already say: the figures,
 * and the year when the car's name does not lead with it (live names usually do not).
 * On both, the make is a cell only when the name does not start with it.
 *
 * Cars read from the live backend have no figures (the public reads do not return them). Nothing
 * is invented to fill a cell, and a cell with nothing to say is left out.
 */
export function vehicleSheetCells(
  vehicle: Pick<Vehicle, 'name' | 'make' | 'year' | 'minRentalDays' | 'specs'>,
  driverAge: number,
): { phone: SheetCell[]; laptop: SheetCell[] } {
  const said = (cell: SheetCell) => cell.value.trim() !== '' && cell.value !== '0';
  const says = nameSays(vehicle.name, vehicle.make);
  const year: SheetCell = { label: 'Year', value: String(vehicle.year ?? '') };
  const make: SheetCell[] = says.make ? [] : [{ label: 'Make', value: (vehicle.make ?? '').trim() }];
  const figures: SheetCell[] = vehicle.specs
    ? [
        { label: '0–60 mph', value: vehicle.specs.zeroToSixty ?? '' },
        { label: 'Power', value: vehicle.specs.power ?? '' },
        { label: 'Engine', value: vehicle.specs.engine ?? '' },
        { label: 'Transmission', value: vehicle.specs.transmission ?? '' },
      ]
    : [];
  const rental: SheetCell[] = [
    ...(vehicle.minRentalDays > 1 ? [{ label: 'Minimum rental', value: `${vehicle.minRentalDays} days` }] : []),
    { label: 'Drivers', value: `${driverAge}+, ID verified before pickup` },
  ];
  return {
    phone: [year, ...make, ...rental, ...figures].filter(said),
    laptop: [...(says.year ? [] : [year]), ...make, ...figures].filter(said),
  };
}
