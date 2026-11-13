import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Tailwind 클래스 조건부 병합 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
