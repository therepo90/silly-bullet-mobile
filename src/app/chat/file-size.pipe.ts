import { Pipe, type PipeTransform } from '@angular/core';

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;
const STEP = 1000;

/** 1234567 → "1.2 MB" */
@Pipe({ name: 'fileSize' })
export class FileSizePipe implements PipeTransform {
  public transform(bytes: number): string {
    const power = Math.min(Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(STEP)), UNITS.length - 1);
    return new Intl.NumberFormat('en', {
      style: 'unit',
      unit: UNITS[power] ?? 'byte',
      maximumFractionDigits: power === 0 ? 0 : 1,
    }).format(bytes / STEP ** power);
  }
}
