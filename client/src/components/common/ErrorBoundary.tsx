import React from 'react'

interface ErrorBoundaryProps {
    children: React.ReactNode
    /** Zmiana tej wartości (np. adresu strony) czyści błąd i rysuje dzieci od nowa. */
    resetKey?: unknown
    fallback: (error: Error, reset: () => void) => React.ReactNode
}

interface ErrorBoundaryState {
    error: Error | null
    errorKey: unknown
}

/**
 * Łapie błędy rzucone podczas renderowania komponentów poniżej i pokazuje fallback zamiast białej strony.
 *
 * Musi być klasą: React (także 19) nie ma hooka do łapania błędów renderu –
 * służą do tego tylko metody getDerivedStateFromError i componentDidCatch.
 *
 * Nie łapie błędów w handlerach zdarzeń (onClick), w kodzie asynchronicznym (fetch, setTimeout)
 * ani w samym sobie. Błędy API obsługują toasty i stany błędów na stronach.
 */
class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    override state: ErrorBoundaryState = { error: null, errorKey: undefined }

    static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
        return { error: error instanceof Error ? error : new Error(String(error)) }
    }

    static getDerivedStateFromProps(props: ErrorBoundaryProps, state: ErrorBoundaryState): Partial<ErrorBoundaryState> | null {
        // Zapamiętujemy, przy jakim resetKey wystąpił błąd; gdy resetKey się zmieni (inna strona) – czyścimy błąd.
        if (state.error && state.errorKey !== props.resetKey) {
            return { error: null, errorKey: props.resetKey }
        }
        if (!state.error) return { errorKey: props.resetKey }
        return null
    }

    override componentDidCatch(error: Error, info: React.ErrorInfo) {
        console.error('Błąd renderowania aplikacji:', error, info.componentStack)
    }

    reset = () => this.setState({ error: null })

    override render() {
        if (this.state.error) return this.props.fallback(this.state.error, this.reset)
        return this.props.children
    }
}

export default ErrorBoundary
