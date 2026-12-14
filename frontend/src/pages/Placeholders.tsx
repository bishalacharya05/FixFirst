import { Link } from 'react-router'
import { EmptyState } from '../components/States'

export function MyReportsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My reports</h1>
      <EmptyState title="Nothing here yet">Your reports and the ones you follow will appear here.</EmptyState>
    </div>
  )
}

export function WorkerJobsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My jobs</h1>
      <EmptyState title="No assigned jobs">Jobs an admin assigns to you will appear here.</EmptyState>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="btn-secondary mt-4">Back to reports</Link>
    </div>
  )
}
