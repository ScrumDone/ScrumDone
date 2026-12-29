import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/queryClient.ts'
import AppErrorBoundary from './components/common/AppErrorBoundary.tsx'
import Toaster from './components/common/Toaster.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
        {/* Poza ErrorBoundary: toasty działają także, gdy aplikacja pokazuje ekran awarii. */}
        <Toaster />
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)
