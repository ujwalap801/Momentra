import { BadRequestException } from '@nestjs/common';

export function parseLocalDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new BadRequestException('Invalid local date');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value)
    throw new BadRequestException('Invalid local date');
  return date;
}

export function parseDateRange(from: unknown, to: unknown) {
  if (typeof from !== 'string' || typeof to !== 'string')
    throw new BadRequestException('Both from and to dates are required');
  const start = parseLocalDate(from);
  const end = parseLocalDate(to);
  const days = (end.valueOf() - start.valueOf()) / 86_400_000;
  if (days < 0 || days > 366)
    throw new BadRequestException(
      'Date range must be ordered and at most 366 days',
    );
  return { start, end };
}
