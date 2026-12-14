export type Role = 'resident' | 'admin' | 'worker'

export interface User {
  id: number
  email: string
  full_name: string
  role: Role
  created_at: string
}

export interface TokenResponse {
  access_token: string
  token_type: 'bearer'
  user: User
}
