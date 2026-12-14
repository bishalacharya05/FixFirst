import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="btn-secondary mt-4">Back to reports</Link>
    </div>
  )
}
