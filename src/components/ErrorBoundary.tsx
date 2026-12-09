import { Component, ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
  fallback?: ReactNode
}

interface State {
  hasError: boolean
  error?: Error
}

export default class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('خطأ في التطبيق:', error, errorInfo)

    // Handle chunk loading and dynamic import errors gracefully by reloading once
    const msg = error?.message || ''
    const isDynamicImportError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('error loading dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('Outdated Optimize Dep')

    if (isDynamicImportError && typeof window !== 'undefined') {
      const storageKey = 'vite_retry_chunk_' + window.location.pathname
      const lastRetry = sessionStorage.getItem(storageKey)
      const now = Date.now()
      if (!lastRetry || now - parseInt(lastRetry, 10) > 8000) {
        sessionStorage.setItem(storageKey, String(now))
        window.location.reload()
      }
    }
  }

  public render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="min-h-screen flex items-center justify-center bg-background p-4" dir="rtl">
          <div className="text-center max-w-md">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/20 flex items-center justify-center">
              <svg className="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h2 className="text-xl font-bold text-foreground mb-2" style={{ fontFamily: 'Doran, sans-serif' }}>
              حدث خطأ غير متوقع
            </h2>
            <p className="text-muted-foreground mb-4" style={{ fontFamily: 'Doran, sans-serif' }}>
              نعتذر عن هذا الخطأ. يرجى تحديث الصفحة للمتابعة.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 transition-colors"
              style={{ fontFamily: 'Doran, sans-serif' }}
            >
              تحديث الصفحة
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
