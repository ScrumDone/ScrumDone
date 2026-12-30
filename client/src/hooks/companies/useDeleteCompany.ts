import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteCompany } from '../../api/companies';

export function useDeleteCompany() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (companyId: string) => deleteCompany(companyId),
    onSuccess: (_result, companyId) => {
      // Najpierw usuwamy z cache dane usuniętej firmy (szczegóły, notatki, historia).
      // Inaczej inwalidacja ['companies'] odświeżyłaby je jeszcze przed przekierowaniem → 404 i zbędny toast.
      queryClient.removeQueries({ queryKey: ['companies', companyId] });
      // Inwalidujemy listę firm, aby po usunięciu widok był aktualny
      queryClient.invalidateQueries({ queryKey: ['companies'] });
    },
  });
}