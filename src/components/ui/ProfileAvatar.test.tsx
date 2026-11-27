import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProfileAvatar } from './profile-avatar';

describe('ProfileAvatar 공용 원형 아바타', () => {
  it('profileImageUrl이 유효하면 loading="lazy"와 명시적 크기를 가진 이미지를 렌더링한다', () => {
    render(
      <ProfileAvatar
        name="어머니"
        imageUrl="https://media.ttagyulab.com/profiles/12/avatar.jpg"
        size="lg"
      />,
    );

    const img = screen.getByRole('img', { name: '어머니 프로필 사진' });
    expect(img).toHaveAttribute('src', 'https://media.ttagyulab.com/profiles/12/avatar.jpg');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveAttribute('width', '56');
    expect(img).toHaveAttribute('height', '56');
    expect(screen.queryByTestId('profile-avatar-fallback')).not.toBeInTheDocument();
  });

  it('xl(72px) 및 2xl(96px) 확대 스케일을 정확히 렌더링한다', () => {
    const { rerender } = render(
      <ProfileAvatar
        name="어머니"
        imageUrl="https://media.ttagyulab.com/profiles/12/avatar.jpg"
        size="xl"
      />,
    );
    const xlImg = screen.getByRole('img', { name: '어머니 프로필 사진' });
    expect(xlImg).toHaveAttribute('width', '72');
    expect(xlImg).toHaveAttribute('height', '72');

    rerender(
      <ProfileAvatar
        name="어머니"
        imageUrl="https://media.ttagyulab.com/profiles/12/avatar.jpg"
        size="2xl"
      />,
    );
    const xxlImg = screen.getByRole('img', { name: '어머니 프로필 사진' });
    expect(xxlImg).toHaveAttribute('width', '96');
    expect(xxlImg).toHaveAttribute('height', '96');
  });

  it('profileImageUrl이 없거나 공백이면 딥 틸·세이지 그린 이니셜 폴백을 표시한다', () => {
    render(<ProfileAvatar name="홍길동" imageUrl={null} size="md" />);

    const fallback = screen.getByTestId('profile-avatar-fallback');
    expect(fallback).toHaveTextContent('홍');
    expect(fallback).toHaveClass('bg-sage', 'text-primary', 'border-sage-border', 'rounded-full');
  });

  it('이미지 로드 실패(onError) 시 이니셜 폴백으로 전환되고, 새 imageUrl이 전달되면 다시 이미지를 렌더링한다', () => {
    const { rerender } = render(
      <ProfileAvatar
        name="alice"
        imageUrl="https://media.ttagyulab.com/profiles/12/broken.jpg"
        size="sm"
      />,
    );

    const img = screen.getByRole('img', { name: 'alice 프로필 사진' });
    fireEvent.error(img);

    const fallback = screen.getByTestId('profile-avatar-fallback');
    expect(fallback).toHaveTextContent('A');

    rerender(
      <ProfileAvatar
        name="alice"
        imageUrl="https://media.ttagyulab.com/profiles/12/fixed.webp"
        size="sm"
      />,
    );

    const recoveredImg = screen.getByRole('img', { name: 'alice 프로필 사진' });
    expect(recoveredImg).toHaveAttribute(
      'src',
      'https://media.ttagyulab.com/profiles/12/fixed.webp',
    );
  });
});
