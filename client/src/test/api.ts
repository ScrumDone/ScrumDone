import { http, HttpResponse, type JsonBodyType } from 'msw'
import { server } from './server'

export const API = 'http://api.test'

/** Pełny adres endpointu podstawionego API. */
export const apiUrl = (path: string) => `${API}${path}`

/** Odpowiedź w formacie ProblemDetails, jak z GlobalExceptionHandler na backendzie. */
export const problem = (status: number, detail?: string, errors?: Record<string, string[]>) =>
    HttpResponse.json(
        { title: detail ?? `HTTP ${status}`, status, ...(detail ? { detail } : {}), ...(errors ? { errors } : {}) },
        { status },
    )

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

/** Skrót: endpoint zawsze zwraca ten JSON (albo 204, gdy body nie podano). */
export function respond(method: Method, path: string, body?: JsonBodyType, status = 200) {
    server.use(
        http[method](apiUrl(path), () =>
            body === undefined ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(body, { status }),
        ),
    )
}

/** Zapisuje treści żądań wysłanych na endpoint – do sprawdzania, co aplikacja wysłała. */
export function captureRequests(
    method: Method,
    path: string,
    response: () => Response = () => new HttpResponse(null, { status: 204 }),
) {
    const bodies: unknown[] = []
    server.use(
        http[method](apiUrl(path), async ({ request }) => {
            const text = await request.text()
            bodies.push(text ? JSON.parse(text) : undefined)
            return response()
        }),
    )
    return bodies
}
