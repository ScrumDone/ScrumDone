export type ApiValidationErrors = Record<string, string[]>;

type ApiErrorBody = {
  title?: string;
  errors?: ApiValidationErrors;
  detail?: string;
};

/** Przekroczony limit zapytań (429). Serwer odpowiada po angielsku, a część stron pokazuje treść błędu wprost. */
export const TOO_MANY_REQUESTS_MESSAGE = 'Zbyt wiele prób. Odczekaj chwilę i spróbuj ponownie.';

export class ApiError extends Error {
  status: number;
  title?: string;
  errors?: ApiValidationErrors;
  body?: unknown;

  constructor(
    message: string,
    status: number,
    options?: { title?: string; errors?: ApiValidationErrors; body?: unknown },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;

    if (options?.title) {
      this.title = options.title;
    }

    if (options?.errors) {
      this.errors = options.errors;
    }

    if (options?.body !== undefined) {
      this.body = options.body;
    }
  }
}

function formatValidationMessage(errors: ApiValidationErrors): string {
  const parts = Object.entries(errors).flatMap(([field, messages]) =>
    messages.map((message) => `${field}: ${message}`),
  );

  return parts.join('; ');
}
  
  function getBaseUrl(): string {
    const url = import.meta.env.VITE_API_URL;
    if (!url) {
      throw new Error('Brak VITE_API_URL w .env.development');
    }
    return url.replace(/\/$/, ''); // bez slasha na końcu
  }
  
  export type QueryParamValue = string | number | boolean | undefined | null | string[];

  export function buildUrl(
    path: string,
    params?: Record<string, QueryParamValue>,
  ): string {
    const url = new URL(path.startsWith('/') ? path : `/${path}`, getBaseUrl());
  
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null) continue;

        if (Array.isArray(value)) {
          value.forEach((item) => url.searchParams.append(key, String(item)));
        } else {
          url.searchParams.set(key, String(value));
        }
      }
    }
  
    return url.toString();
  }

  /** Parse ProblemDetails / validation JSON into ApiError (used by fetch + XHR). */
  export function apiErrorFromBody(status: number, body: unknown): ApiError {
    let message = `HTTP ${status}`;
    let title: string | undefined;
    let errors: ApiValidationErrors | undefined;

    if (body && typeof body === 'object') {
      const problem = body as ApiErrorBody;
      title = problem.title;
      errors = problem.errors;

      if (errors && Object.keys(errors).length > 0) {
        message = formatValidationMessage(errors);
      } else if (problem.detail?.trim()) {
        message = problem.detail;
      } else if (title) {
        message = title;
      }
    }

    if (status === 429) message = TOO_MANY_REQUESTS_MESSAGE;

    return new ApiError(message, status, {
      ...(title ? { title } : {}),
      ...(errors ? { errors } : {}),
      ...(body !== undefined ? { body } : {}),
    });
  }

  function parseFilenameFromContentDisposition(header: string | null): string | null {
    if (!header) return null;

    const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
    if (utf8Match?.[1]) {
      try {
        return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
      } catch {
        return utf8Match[1].trim().replace(/^"|"$/g, '');
      }
    }

    const plainMatch = /filename\s*=\s*("?)([^";]+)\1/i.exec(header);
    if (plainMatch?.[2]) {
      return plainMatch[2].trim();
    }

    return null;
  }
  
  async function parseResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      throw apiErrorFromBody(response.status, body);
    }
  
    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (text.length === 0) {
      return undefined as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      return text as T;
    }
  }

  export type BlobDownloadResult = {
    blob: Blob;
    filename: string | null;
  };

  export async function apiGetBlob(
    path: string,
    params?: Record<string, QueryParamValue>,
  ): Promise<BlobDownloadResult> {
    const response = await fetch(buildUrl(path, params), {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: '*/*',
      },
    });

    if (!response.ok) {
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      throw apiErrorFromBody(response.status, body);
    }

    const blob = await response.blob();
    const filename = parseFilenameFromContentDisposition(
      response.headers.get('Content-Disposition'),
    );

    return { blob, filename };
  }
  
  export async function apiGet<T>(
    path: string,
    params?: Record<string, QueryParamValue>,
  ): Promise<T> {
    const response = await fetch(buildUrl(path, params), {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });
    return parseResponse<T>(response);
  }
  
  export async function apiPost<T, B = unknown>(
    path: string,
    body?: B,
  ): Promise<T> {
    const response = await fetch(buildUrl(path), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return parseResponse<T>(response);
  }
  
  export async function apiPatch<T, B = unknown>(
    path: string,
    body: B,
  ): Promise<T> {
    const response = await fetch(buildUrl(path), {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return parseResponse<T>(response);
  }

  export async function apiPut<T, B = unknown>(
    path: string,
    body: B,
  ): Promise<T> {
    const response = await fetch(buildUrl(path), {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return parseResponse<T>(response);
  }
  
  export async function apiPostForm<T>(path: string, body: FormData): Promise<T> {
    const response = await fetch(buildUrl(path), {
      method: 'POST',
      credentials: 'include',
      body,
    });
    return parseResponse<T>(response);
  }

  export async function apiPutForm<T>(path: string, body: FormData): Promise<T> {
    const response = await fetch(buildUrl(path), {
      method: 'PUT',
      credentials: 'include',
      body,
    });
    return parseResponse<T>(response);
  }

  export async function apiDelete(path: string): Promise<void> {
    const response = await fetch(buildUrl(path), {
      method: 'DELETE',
      credentials: 'include',
    });
    return parseResponse<void>(response);
  }