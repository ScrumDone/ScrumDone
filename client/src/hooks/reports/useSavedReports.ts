import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteReport, getSavedReport, getSavedReports, saveReport } from '../../api/reports';

const SAVED_REPORTS_KEY = ['reports', 'saved', 'list'] as const;
const savedReportKey = (reportId: string) => ['reports', 'saved', 'detail', reportId] as const;

export function useSavedReports(page: number, limit: number) {
  return useQuery({
    queryKey: [...SAVED_REPORTS_KEY, { page, limit }],
    queryFn: () => getSavedReports(page, limit),
    placeholderData: keepPreviousData,
  });
}

export function useSavedReport(reportId: string) {
  return useQuery({
    queryKey: savedReportKey(reportId),
    queryFn: () => getSavedReport(reportId),
    enabled: Boolean(reportId),
  });
}

export function useSaveReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reportId, name }: { reportId: string; name: string }) => saveReport(reportId, name),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SAVED_REPORTS_KEY }),
  });
}

export function useDeleteReport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reportId: string) => deleteReport(reportId),
    onSuccess: (_data, reportId) => queryClient.removeQueries({ queryKey: savedReportKey(reportId) }),
    // Także po błędzie: raport mógł zniknąć w międzyczasie, więc lista ma pokazać stan z serwera.
    onSettled: () => queryClient.invalidateQueries({ queryKey: SAVED_REPORTS_KEY }),
  });
}
