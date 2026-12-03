import type { Vehicle } from '@/domain/booking/types';

export type SheetCell = { label: string; value: string };

/**
 * The cells of the car page's ruled sheet (owner decision 2026-12-02, look option B chosen from
 * mockups).
 *
 * A phone shows the year, the rental facts and the car's own figures. A laptop shows the figures
 * alone: the year is in the title just above the sheet, and the booking card beside the photo
 * already gives the rental facts.
 *
 * Cars read from the live backend have no figures (the public reads do not return them), so on a
 * laptop their sheet is the pickup line alone. Nothing is invented to fill a cell, and a cell with
 * nothing to say is left out.
 */
export function vehicleSheetCells(
  vehicle: Pick<Vehicle, 'year' | 'minRentalDays' | 'specs'>,
  driverAge: number,
): { phone: SheetCell[]; laptop: SheetCell[] } {
  const said = (cell: SheetCell) => cell.value.trim() !== '' && cell.value !== '0';
  const figures: SheetCell[] = vehicle.specs
    ? [
        { label: '0–60 mph', value: vehicle.specs.zeroToSixty ?? '' },
        { label: 'Power', value: vehicle.specs.power ?? '' },
        { label: 'Engine', value: vehicle.specs.engine ?? '' },
        { label: 'Transmission', value: vehicle.specs.transmission ?? '' },
      ].filter(said)
    : [];
  const rental: SheetCell[] = [
    ...(vehicle.minRentalDays > 1 ? [{ label: 'Minimum rental', value: `${vehicle.minRentalDays} days` }] : []),
    { label: 'Drivers', value: `${driverAge}+, ID verified before pickup` },
  ];
  return {
    phone: [{ label: 'Year', value: String(vehicle.year ?? '') }, ...rental, ...figures].filter(said),
    laptop: figures,
  };
}
