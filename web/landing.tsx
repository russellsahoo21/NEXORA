import { type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { api, Brand, Field, Form } from './ui'

export function AccountPage({ title, description, children }: { title: string, description: string, children: ReactNode }) {
  return <main className="account-page">
    <div className="account-art"><img src="/workbench.webp" alt="" /></div>
    <section>
      <a href="/home.html"><Brand /></a>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </section>
  </main>
}

export function AuthPage({ invite, reload }: { invite: boolean, reload: () => Promise<void> }) {
  const login = location.pathname === '/sign-in.html'
  return <AccountPage title={login ? 'Welcome back' : 'Create your account'}
    description={login ? 'Sign in to your workspace.' : 'Set up your profile, then name your company.'}>
    <Form label={login ? 'Sign in' : 'Create account'} submit={async d => {
      await api(login ? '/api/login' : '/api/signup', d)
      history.replaceState(null, '', '/')
      await reload()
    }}>
      {!login && <Field name="name" label="Your name" autoComplete="name" required />}
      <Field name="email" label="Email" type="email" autoComplete="email" required />
      <Field name="password" label="Password" type="password" minLength={12} placeholder="At least 12 characters" autoComplete={login ? 'current-password' : 'new-password'} required />
      {invite && !login && <Field name="invite" label="Invitation code" required />}
    </Form>
    <a href={login ? '/sign-up.html' : '/sign-in.html'}>{login ? 'New here? Create account' : 'Already registered? Sign in'}</a>
    <a className="back-home" href="/home.html"><ArrowLeft /> Back to home</a>
  </AccountPage>
}
