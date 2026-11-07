import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The fully consolidated central application router shell
import App from './App.tsx'

// Global styling registration pointing explicitly to the compiled v4 tokens file
import './styles/index.css'

// Initialise the centralized TanStack query cache layer for asynchronous container operations
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
})

// Bind and mount the application tree natively to the document anchor root layout node
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* 
        Note: Separate <ThemeProvider> tags are intentionally removed. 
        Theme palette shifts are handled natively via data-theme mutations directly on the DOM root.
      */}
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
