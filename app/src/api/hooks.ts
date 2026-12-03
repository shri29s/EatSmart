import { useQuery } from '@tanstack/react-query';
import { apiCall } from '@/services/api';
import type { Me, ReceiptOut, Report, Recommendations } from './generated';
export type { Me, ReceiptOut, Report, Profile, Item, ReviewItem as ItemInput, Spending } from './generated';
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: async () => (await apiCall.get<Me>('/me')).data });
export const useReceipts = () => useQuery({ queryKey: ['receipts'], queryFn: async () => (await apiCall.get<ReceiptOut[]>('/receipts')).data });
export const useReport = (period: 'weekly' | 'monthly', start?: string) => useQuery({ queryKey: ['report', period, start], queryFn: async () => (await apiCall.get<Report>('/reports', { params: { period, start } })).data });
export const useRecommendations = () => useQuery({ queryKey: ['recommendations'], queryFn: async () => (await apiCall.get<Recommendations>('/recommendations')).data });
