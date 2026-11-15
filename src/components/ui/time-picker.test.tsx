import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TimePicker, formatTime24, parseTime24 } from './time-picker';

function ControlledTimePicker({
  initial = '',
  allowClear = false,
  disabled = false,
}: {
  initial?: string;
  allowClear?: boolean;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <label htmlFor="test-time-picker">복용 시각</label>
      <TimePicker
        id="test-time-picker"
        labelPrefix="복용"
        value={value}
        onChange={setValue}
        allowClear={allowClear}
        disabled={disabled}
      />
      <span data-testid="time-output">{value}</span>
    </div>
  );
}

describe('TimePicker 컴포넌트 및 12/24시간 변환', () => {
  it('parseTime24 및 formatTime24가 자정·정오·오후 시각을 정확히 변환한다', () => {
    expect(parseTime24('00:05')).toEqual({ period: 'AM', hour12: '12', minute: '05' });
    expect(parseTime24('12:30')).toEqual({ period: 'PM', hour12: '12', minute: '30' });
    expect(parseTime24('18:45')).toEqual({ period: 'PM', hour12: '6', minute: '45' });
    expect(parseTime24('')).toBeNull();

    expect(formatTime24('AM', '12', '00')).toBe('00:00');
    expect(formatTime24('PM', '12', '15')).toBe('12:15');
    expect(formatTime24('PM', '9', '30')).toBe('21:30');
    expect(formatTime24('AM', '8', '05')).toBe('08:05');
  });

  it('오전/오후·시·분 선택 시 24시간 "HH:mm" 문자열로 반영되고 지우기를 지원한다', () => {
    render(<ControlledTimePicker initial="" allowClear />);

    const periodSelect = screen.getByLabelText('복용 시각');
    const hourSelect = screen.getByLabelText('복용 시');
    const minuteSelect = screen.getByLabelText('복용 분');

    fireEvent.change(periodSelect, { target: { value: 'PM' } });
    fireEvent.change(hourSelect, { target: { value: '7' } });
    fireEvent.change(minuteSelect, { target: { value: '25' } });
    expect(screen.getByTestId('time-output')).toHaveTextContent('19:25');

    fireEvent.click(screen.getByRole('button', { name: '복용 시각 지우기' }));
    expect(screen.getByTestId('time-output')).toHaveTextContent('');
  });

  it('disabled 상태에서는 모든 셀렉트가 비활성화되고 비례 폭·tabular-nums 클래스가 적용된다', () => {
    render(<ControlledTimePicker initial="08:00" disabled />);

    const periodSelect = screen.getByLabelText('복용 시각');
    const hourSelect = screen.getByLabelText('복용 시');
    const minuteSelect = screen.getByLabelText('복용 분');

    expect(periodSelect).toBeDisabled();
    expect(hourSelect).toBeDisabled();
    expect(minuteSelect).toBeDisabled();
    expect(periodSelect.className).toContain('min-w-[4.75rem]');
    expect(hourSelect.className).toContain('min-w-[4rem]');
    expect(hourSelect.className).toContain('tabular-nums');
    expect(minuteSelect.className).toContain('min-w-[4rem]');
    expect(minuteSelect.className).toContain('tabular-nums');
  });
});
