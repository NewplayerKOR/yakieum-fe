import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '@/components/ui/dialog';
import { resetTopLayerFeatureCacheForTest } from '@/lib/top-layer';
import { TimePicker, formatTime24, formatTimeDisplay12, parseTime24 } from './time-picker';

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

describe('TimePicker 단일 Top-Layer 통합 시간 피커 및 12/24시간 변환', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetTopLayerFeatureCacheForTest();
  });

  it('parseTime24, formatTime24, formatTimeDisplay12가 자정·정오·오후 시각을 정확히 변환한다', () => {
    expect(parseTime24('00:05')).toEqual({ period: 'AM', hour12: '12', minute: '05' });
    expect(parseTime24('12:30')).toEqual({ period: 'PM', hour12: '12', minute: '30' });
    expect(parseTime24('18:45')).toEqual({ period: 'PM', hour12: '6', minute: '45' });
    expect(parseTime24('')).toBeNull();

    expect(formatTime24('AM', '12', '00')).toBe('00:00');
    expect(formatTime24('PM', '12', '15')).toBe('12:15');
    expect(formatTime24('PM', '9', '30')).toBe('21:30');
    expect(formatTime24('AM', '8', '05')).toBe('08:05');

    expect(formatTimeDisplay12('08:30')).toBe('오전 08:30');
    expect(formatTimeDisplay12('18:30')).toBe('오후 06:30');
    expect(formatTimeDisplay12('')).toBe('');
  });

  it('단일 패널에서 오전/오후·시·분을 동시 선택 후 [적용] 1회로 확정하고, 빠른 시각 칩·지우기·5분/1분 전환을 지원한다', () => {
    render(<ControlledTimePicker initial="" allowClear />);

    const trigger = screen.getByLabelText('복용 시각');
    expect(trigger).toHaveTextContent('시각 선택');

    // 1. 빠른 시각 1-Tap 칩으로 즉시 확정
    fireEvent.click(trigger);
    const panel = screen.getByRole('dialog', { name: '복용 시각 선택' });
    fireEvent.click(within(panel).getByRole('button', { name: /빠른 시각 18:30/ }));
    expect(screen.getByTestId('time-output')).toHaveTextContent('18:30');
    expect(trigger).toHaveTextContent('오후 06:30');
    expect(screen.queryByRole('dialog', { name: '복용 시각 선택' })).not.toBeInTheDocument();

    // 2. 단일 패널에서 오전/오후 + 시 + 1분 단위 전환 후 분 선택 → [적용] 1회 완료
    fireEvent.click(trigger);
    const panel2 = screen.getByRole('dialog', { name: '복용 시각 선택' });
    fireEvent.click(within(panel2).getByRole('button', { name: '오후' }));
    fireEvent.click(within(panel2).getByRole('option', { name: '7시' }));
    fireEvent.click(within(panel2).getByRole('button', { name: '1분 단위' }));
    fireEvent.click(within(panel2).getByRole('option', { name: '23분' }));

    expect(within(panel2).getByTestId('timepicker-draft-preview')).toHaveTextContent('오후 07:23');
    // 적용 전에는 값이 아직 커밋되지 않음
    expect(screen.getByTestId('time-output')).toHaveTextContent('18:30');

    fireEvent.click(within(panel2).getByRole('button', { name: '적용' }));
    expect(screen.getByTestId('time-output')).toHaveTextContent('19:23');
    expect(trigger).toHaveTextContent('오후 07:23');

    // 3. 5분 배수가 아닌 값(19:23)으로 다시 열면 1분 단위가 자동 활성화된 상태로 유지된다
    fireEvent.click(trigger);
    const panel3 = screen.getByRole('dialog', { name: '복용 시각 선택' });
    expect(within(panel3).getByRole('button', { name: '1분 단위' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Esc 취소 시 기존 값 유지
    fireEvent.click(within(panel3).getByRole('option', { name: '10시' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '복용 시각 선택' })).not.toBeInTheDocument();
    expect(screen.getByTestId('time-output')).toHaveTextContent('19:23');

    // 4. allowClear [×] 지우기
    fireEvent.click(screen.getByRole('button', { name: '복용 시각 지우기' }));
    expect(screen.getByTestId('time-output')).toHaveTextContent('');
  });

  it('키보드 화살표(ArrowDown/ArrowUp)로 휠 값을 이동해 [적용]할 수 있고 disabled 상태에서는 열리지 않는다', () => {
    const { rerender } = render(<ControlledTimePicker initial="08:00" />);

    fireEvent.click(screen.getByLabelText('복용 시각'));
    const hourListbox = screen.getByRole('listbox', { name: '시 선택' });
    const minuteListbox = screen.getByRole('listbox', { name: '분 선택' });

    fireEvent.keyDown(hourListbox, { key: 'ArrowDown' });
    fireEvent.keyDown(minuteListbox, { key: 'ArrowDown' });
    expect(screen.getByTestId('timepicker-draft-preview')).toHaveTextContent('오전 09:05');

    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(screen.getByTestId('time-output')).toHaveTextContent('09:05');

    rerender(<ControlledTimePicker initial="09:05" disabled />);
    const disabledTrigger = screen.getByLabelText('복용 시각');
    expect(disabledTrigger).toBeDisabled();
    fireEvent.click(disabledTrigger);
    expect(screen.queryByRole('dialog', { name: '복용 시각 선택' })).not.toBeInTheDocument();
  });

  it('<dialog showModal()> 내부에 중첩된 TimePicker 외부 클릭 시 TimePicker만 닫히고 부모 모달은 유지된다', () => {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });

    const onParentOpenChange = vi.fn();
    function NestedModalHarness() {
      const [time, setTime] = useState('08:00');
      return (
        <Dialog open onOpenChange={onParentOpenChange} title="부모 모달">
          <label htmlFor="nested-time">알람 시각</label>
          <TimePicker id="nested-time" labelPrefix="알람" value={time} onChange={setTime} />
        </Dialog>
      );
    }

    const { container } = render(<NestedModalHarness />);
    const parentDialog = container.querySelector('dialog') as HTMLDialogElement;
    parentDialog.getBoundingClientRect = () =>
      ({
        left: 100,
        top: 100,
        right: 500,
        bottom: 500,
        width: 400,
        height: 400,
        x: 100,
        y: 100,
        toJSON: () => {},
      }) as DOMRect;

    fireEvent.click(screen.getByLabelText('알람 시각'));
    expect(screen.getByRole('dialog', { name: '알람 시각 선택' })).toBeInTheDocument();

    // 모달 외부 좌표 클릭 시 TimePicker만 닫히고 부모 Dialog onOpenChange(false)는 호출되지 않는다
    fireEvent.pointerDown(parentDialog, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(parentDialog, { clientX: 10, clientY: 10 });

    expect(screen.queryByRole('dialog', { name: '알람 시각 선택' })).not.toBeInTheDocument();
    expect(onParentOpenChange).not.toHaveBeenCalledWith(false);
    expect(parentDialog).toHaveAttribute('open');
  });
});
