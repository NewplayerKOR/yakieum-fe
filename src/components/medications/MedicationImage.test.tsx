import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MedicationImage } from '@/components/medications/MedicationImage';

describe('MedicationImage', () => {
  it('이미지 URL이 있으면 lazy 로딩과 비동기 디코딩 속성을 적용한 img를 렌더링한다', () => {
    render(
      <MedicationImage
        src="https://example.com/pill.png"
        alt="타이레놀정500mg"
        className="h-12 w-16"
      />,
    );

    const img = screen.getByRole('img', { name: '타이레놀정500mg' });
    expect(img).toHaveAttribute('src', 'https://example.com/pill.png');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
  });

  it('이미지 로드 실패 시 대체 알약 아이콘으로 전환하고 새 URL이 주어지면 다시 이미지를 시도한다', () => {
    const { container, rerender } = render(
      <MedicationImage
        src="https://example.com/broken.png"
        alt="깨진 이미지"
        className="h-12 w-16"
      />,
    );

    const brokenImg = screen.getByRole('img', { name: '깨진 이미지' });
    fireEvent.error(brokenImg);

    expect(screen.queryByRole('img', { name: '깨진 이미지' })).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();

    rerender(
      <MedicationImage
        src="https://example.com/recovered.png"
        alt="복구된 이미지"
        className="h-12 w-16"
      />,
    );

    const recoveredImg = screen.getByRole('img', { name: '복구된 이미지' });
    expect(recoveredImg).toHaveAttribute('src', 'https://example.com/recovered.png');
  });

  it('hideFallbackWhenMissing이 true이면 URL 부재 또는 로드 실패 시 아무것도 렌더링하지 않는다', () => {
    const { container, rerender } = render(
      <MedicationImage
        src={null}
        alt="빈 이미지"
        className="h-24 w-36"
        hideFallbackWhenMissing
      />,
    );

    expect(container).toBeEmptyDOMElement();

    rerender(
      <MedicationImage
        src="https://example.com/broken2.png"
        alt="깨진 상세 이미지"
        className="h-24 w-36"
        hideFallbackWhenMissing
      />,
    );

    fireEvent.error(screen.getByRole('img', { name: '깨진 상세 이미지' }));
    expect(container).toBeEmptyDOMElement();
  });
});
