import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export interface Settings {
  shop_name: string;
  shop_phone: string;
  storage_capacity_kg: string;
  receipt_footer_en: string;
  receipt_footer_ur: string;
  wastage_warn_pct: number;
  pisai_fee_basis: 'net' | 'gross';
  show_man: boolean;
  idle_lock_minutes: number;
  receipt_width_mm: 58 | 80;
}

export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') }).data;
