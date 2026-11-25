import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './dialog';
import { DatePicker, formatDateKey, parseDateKey } from './date-picker';

function ControlledDatePicker({
  initial = '',
  maxDate,
  minDate,
  allowClear = false,
  presets,
}: {
  initial?: string;
  maxDate?: string;
  minDate?: string;
  allowClear?: boolean;
  presets?: Array<{ label: string; value: string }>;
}) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <label htmlFor="test-date-picker">테스트 날짜</label>
      <DatePicker
        id="test-date-picker"
        value={value}
        onChange={setValue}
        maxDate={maxDate}
        minDate={minDate}
        allowClear={allowClear}
        presets={presets}
      />
      <span data-testid="date-output">{value}</span>
    </div>
  );
}

describe('DatePicker 컴포넌트 및 날짜 경계 유틸', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      });
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      });
    }
  });

  it('parseDateKey는 1900~2100 범위만 허용하고 5자리 연도·불가능한 날짜·UTC 오차를 방지한다', () => {
    const valid = parseDateKey('2026-11-14');
    expect(valid).toBeInstanceOf(Date);
    expect(valid?.getFullYear()).toBe(2026);
    expect(valid?.getMonth()).toBe(10);
    expect(valid?.getDate()).toBe(14);
    expect(formatDateKey(valid!)).toBe('2026-11-14');

    expect(parseDateKey('10000-01-01')).toBeUndefined();
    expect(parseDateKey('1899-12-31')).toBeUndefined();
    expect(parseDateKey('2101-01-01')).toBeUndefined();
    expect(parseDateKey('2026-02-30')).toBeUndefined();
  });

  it('트리거 클릭 시 즉시 달력을 열고 연도 드롭다운이 1900~maxDate 범위로 제한된다', () => {
    render(<ControlledDatePicker initial="2020-05-10" maxDate="2026-11-14" />);

    const trigger = screen.getByLabelText('테스트 날짜');
    expect(trigger).toHaveAttribute('data-value', '2020-05-10');
    fireEvent.click(trigger);

    const popover = screen.getByRole('dialog', { name: '날짜 선택 달력' });
    expect(popover).toBeInTheDocument();
    expect(popover).toHaveClass('yakieum-day-picker');

    const yearSelect = popover.querySelector('select.rdp-years_dropdown') as HTMLSelectElement | null;
    expect(yearSelect).not.toBeNull();
    const yearValues = Array.from(yearSelect!.options).map((opt) => Number(opt.value));
    expect(Math.min(...yearValues)).toBe(1900);
    expect(Math.max(...yearValues)).toBe(2026);

    fireEvent.click(screen.getByRole('button', { name: /2020.*5월 15일/ }));
    expect(screen.getByTestId('date-output')).toHaveTextContent('2020-05-15');
    expect(screen.queryByRole('dialog', { name: '날짜 선택 달력' })).not.toBeInTheDocument();
  });

  it('빠른 프리셋 선택 및 비우기 버튼 동작을 지원한다', () => {
    render(
      <ControlledDatePicker
        initial="2026-11-01"
        allowClear
        presets={[
          { label: '오늘', value: '2026-11-14' },
          { label: '종료일 없음', value: '' },
        ]}
      />,
    );

    fireEvent.click(screen.getByLabelText('테스트 날짜'));
    fireEvent.click(screen.getByRole('button', { name: '오늘' }));
    expect(screen.getByTestId('date-output')).toHaveTextContent('2026-11-14');

    fireEvent.click(screen.getByRole('button', { name: '날짜 지우기' }));
    expect(screen.getByTestId('date-output')).toHaveTextContent('');
  });

  it('Dialog(<dialog showModal()>) 내부에서도 달력 팝오버가 열리고 선택 시 부모 모달이 닫히지 않는다', () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange} title="모달 내 날짜 선택">
        <ControlledDatePicker initial="2026-11-10" />
      </Dialog>,
    );

    const modalDialog = screen.getByRole('dialog', { name: '모달 내 날짜 선택' });
    const trigger = screen.getByLabelText('테스트 날짜');
    fireEvent.click(trigger);

    const calendarPopover = screen.getByRole('dialog', { name: '날짜 선택 달력' });
    expect(modalDialog.contains(calendarPopover)).toBe(true);
    expect(calendarPopover).toHaveAttribute('data-inline-fallback', 'true');

    // 팝오버 내부 포인터 클릭이 부모 Dialog 외부 클릭 폴백을 유발하지 않아야 한다
    fireEvent.pointerDown(calendarPopover);
    fireEvent.pointerUp(calendarPopover);
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /2026.*11월 20일/ }));
    expect(screen.getByTestId('date-output')).toHaveTextContent('2026-11-20');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('열린 트리거에서 pointerDown 후 바깥에서 pointerUp 되어도 다음 클릭으로 팝오버가 정상 재오픈된다', async () => {
    render(<ControlledDatePicker initial="2026-11-10" />);

    const trigger = screen.getByLabelText('테스트 날짜');
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: '날짜 선택 달력' })).toBeInTheDocument();

    // 열린 상태에서 트리거에 pointerDown 후 바깥에서 pointerUp (드래그 취소)
    fireEvent.pointerDown(trigger);
    fireEvent.pointerUp(document.body);
    await new Promise((resolve) => setTimeout(resolve, 10));

    // 팝오버가 남아 있다면 닫고, 다음 클릭에 막히지 않고 즉시 다시 열려야 한다
    if (screen.queryByRole('dialog', { name: '날짜 선택 달력' })) {
      fireEvent.click(trigger);
      expect(screen.queryByRole('dialog', { name: '날짜 선택 달력' })).not.toBeInTheDocument();
    }

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: '날짜 선택 달력' })).toBeInTheDocument();
  });

  it('Dialog 내부에서 DatePicker 팝오버가 열린 상태로 배경을 클릭하면 팝오버만 닫히고 부모 Dialog는 유지된다', async () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange} title="배경 클릭 보호 모달">
        <ControlledDatePicker initial="2026-11-10" />
      </Dialog>,
    );

    const modalDialog = screen.getByRole('dialog', { name: '배경 클릭 보호 모달' }) as HTMLDialogElement;
    modalDialog.getBoundingClientRect = () =>
      ({ left: 100, right: 500, top: 100, bottom: 500, width: 400, height: 400 }) as DOMRect;
    modalDialog.close = vi.fn(() => {
      onOpenChange(false);
    });

    fireEvent.click(screen.getByLabelText('테스트 날짜'));
    expect(screen.getByRole('dialog', { name: '날짜 선택 달력' })).toBeInTheDocument();

    // DatePicker가 열린 상태에서 Dialog 바깥(10, 10) 클릭 -> 팝오버만 닫히고 Dialog.close는 호출되지 않아야 함
    fireEvent.pointerDown(document.body, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(modalDialog, { clientX: 10, clientY: 10 });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(screen.queryByRole('dialog', { name: '날짜 선택 달력' })).not.toBeInTheDocument();
    expect(modalDialog.close).not.toHaveBeenCalled();

    // 팝오버가 닫힌 뒤 두 번째 배경 클릭은 부모 Dialog를 닫아야 함
    fireEvent.pointerDown(modalDialog, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(modalDialog, { clientX: 10, clientY: 10 });
    expect(modalDialog.close).toHaveBeenCalledTimes(1);
  });
});
