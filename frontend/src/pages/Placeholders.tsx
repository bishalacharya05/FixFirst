import { MapPinOff } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '../components/States'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg py-10">
      <EmptyState icon={MapPinOff} title="Page not found" action={<Link to="/feed" className="btn-primary">Back to the feed</Link>}>
        This page doesn't exist, or the link is wrong.
      </EmptyState>
    </div>
  )
}
