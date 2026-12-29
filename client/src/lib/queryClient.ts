import { QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { toastApiError } from './apiErrorMessage';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** false = nie pokazuj toastu, gdy odświeżenie tych danych się nie uda. */
      errorToast?: boolean;
    };
  }
}

/** 4xx (brak dostępu, nie ma takiego zasobu, złe dane) nie naprawi się od ponowienia – ponawiamy tylko sieć i 5xx. */
const isClientError = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500;

/** Fabryka – testy tworzą świeżego klienta (pusty cache) dla każdego testu, z tymi samymi regułami co aplikacja. */
export const createQueryClient = () => new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      // Pierwsze ładowanie: dane nie istnieją, a strona pokazuje własny stan błędu – toast by go dublował.
      // Toast tylko gdy dane są już na ekranie, a nie udało się ich odświeżyć (inaczej użytkownik by nie wiedział, że są nieaktualne).
      if (query.state.data === undefined) return;
      if (query.meta?.errorToast === false) return;
      toastApiError(error, 'Nie udało się odświeżyć danych.');
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => !isClientError(error) && failureCount < 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const queryClient = createQueryClient();
