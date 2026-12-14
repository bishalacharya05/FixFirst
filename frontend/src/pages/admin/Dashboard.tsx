import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { User } from '../../api/types'
import { EmptyState, ErrorState, Spinner } from '../../components/States'

export function AdminDashboard() {
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api<User[]>('/api/admin/users') })

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Admin</h1>
      <p className="text-sm text-slate-600">Report queue, charts and assignments arrive in later phases.</p>
      <section className="card">
        <h2 className="font-semibold">Users</h2>
        {users.isPending && <Spinner />}
        {users.isError && <ErrorState message={users.error.message} onRetry={() => void users.refetch()} />}
        {users.data?.length === 0 && <EmptyState title="No users" />}
        {users.data && users.data.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-100">
            {users.data.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="truncate">
                  {u.full_name} <span className="text-slate-500">· {u.email}</span>
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{u.role}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
