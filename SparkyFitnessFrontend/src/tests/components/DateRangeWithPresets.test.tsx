import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DateRangePickerWithPresets } from '@/components/ui/DateRangeWithPresets';

jest.mock('react-i18next', () =>
  jest.requireActual('@/tests/mocks/reactI18next')
);
jest.mock('i18next', () => ({
  __esModule: true,
  default: { t: (_key: string, fallback: string) => fallback },
}));
jest.mock('@/contexts/PreferencesContext', () => ({
  usePreferences: () => ({
    formatDate: (date: string) => date,
    formatDateInUserTimezone: () => '2028-02-29',
  }),
}));
jest.mock('@/components/ui/calendar', () => ({
  Calendar: ({
    selected,
    onSelect,
    yearsRange,
  }: {
    selected?: { from?: Date; to?: Date };
    onSelect: (range: { from: Date; to?: Date }) => void;
    yearsRange: number;
  }) => (
    <div
      data-testid="calendar"
      data-from={selected?.from?.getFullYear()}
      data-to={selected?.to?.getFullYear()}
      data-years={yearsRange}
    >
      <button onClick={() => onSelect({ from: new Date(2028, 1, 29) })}>
        Select start
      </button>
    </div>
  ),
}));

it.each([
  ['2 years', '2026-02-28'],
  ['3 years', '2025-02-28'],
  ['5 years', '2023-02-28'],
])('selects %s using calendar years', (label, start) => {
  const onStartDateChange = jest.fn();
  const onEndDateChange = jest.fn();
  render(
    <DateRangePickerWithPresets
      startDate="2028-01-01"
      endDate="2028-02-29"
      onStartDateChange={onStartDateChange}
      onEndDateChange={onEndDateChange}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: /2028-01-01/ }));
  fireEvent.click(screen.getByRole('button', { name: label }));
  expect(onStartDateChange).toHaveBeenCalledWith(start);
  expect(onEndDateChange).toHaveBeenCalledWith('2028-02-29');
});

it('shows old ranges in the calendar and keeps a partial selection on rerender', () => {
  const props = {
    startDate: '2006-11-27',
    endDate: '2028-02-29',
    onStartDateChange: jest.fn(),
    onEndDateChange: jest.fn(),
  };
  const { rerender } = render(<DateRangePickerWithPresets {...props} />);
  fireEvent.click(screen.getByRole('button', { name: /2006-11-27/ }));
  expect(screen.getByTestId('calendar')).toHaveAttribute('data-from', '2006');
  expect(
    Number(screen.getByTestId('calendar').getAttribute('data-years'))
  ).toBeGreaterThanOrEqual(new Date().getFullYear() - 2006);
  fireEvent.click(screen.getByRole('button', { name: 'Select start' }));
  rerender(<DateRangePickerWithPresets {...props} startDate="2028-02-29" />);
  expect(screen.getByTestId('calendar')).not.toHaveAttribute('data-to');
});
