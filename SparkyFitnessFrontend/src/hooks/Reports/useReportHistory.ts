import { getReportHistory } from '@/api/Reports/reportsService';
import { useCallback } from 'react';

export function useReportHistory() {
  return useCallback((userId: string) => getReportHistory(userId), []);
}
