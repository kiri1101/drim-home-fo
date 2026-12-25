import { execFileSync } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { confirmMailedLink, linkMailedTo } from './mail'

const LARAVEL = `${process.env.NUXT_API_BASE ?? 'http://localhost:8000'}/api/v1`
const [command, ...prefix] = (process.env.BACKEND_ARTISAN ?? 'docker compose exec -T app php artisan').split(' ')
const cwd = resolve(process.env.BACKEND_DIR ?? '../drim-home')

function artisan(...args: string[]): void {
  try {
    execFileSync(command!, [...prefix, ...args, '--no-interaction'], { cwd, encoding: 'utf8' })
  } catch (cause) {
    const { stdout = '', stderr = '' } = cause as { stdout?: string, stderr?: string }
    throw new Error(`\`artisan ${args.join(' ')}\` failed in ${cwd} (README, Tests): ${stdout}${stderr}`, { cause })
  }
}

async function call<T>(path: string, token?: string, body?: object): Promise<T> {
  const response = await fetch(`${LARAVEL}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(`Laravel answered ${response.status} to ${path}: ${await response.text()}`)
  }
  return await response.json() as T
}

function authenticatorCode(secret: string): string {
  const bits = [...secret].map(letter => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(letter).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map(byte => Number.parseInt(byte, 2)))
  const step = Buffer.alloc(8)
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const digest = createHmac('sha1', key).update(step).digest()
  const start = digest[digest.length - 1]! & 15
  return String((digest.readUInt32BE(start) & 0x7FFFFFFF) % 1_000_000).padStart(6, '0')
}

async function passSecondStep(token: string): Promise<void> {
  const { data } = await call<{ data: { secret: string } }>('/auth/two-factor', token, {})
  await call('/auth/two-factor/confirm', token, { code: authenticatorCode(data.secret) })
}

async function reviewAsAdmin(verification: string, decision: object): Promise<void> {
  const email = `client-e2e-admin-${randomUUID()}@example.test`
  const password = randomUUID()
  const { token } = await call<{ token: string }>('/auth/register', undefined, { first_name: 'Admin', last_name: 'Test', email, password, password_confirmation: password, country_iso_code: 'CM' })
  await confirmMailedLink(await linkMailedTo(email, '/api/v1/auth/email/verify/'))
  const failures: unknown[] = []
  try {
    artisan('superadmin:designate', email)
    await passSecondStep(token)
    await call(`/admin/verifications/${verification}/review`, token, decision)
  } catch (error) {
    failures.push(error)
  }
  try {
    artisan('superadmin:designate', email, '--revoke')
  } catch (error) {
    failures.push(error)
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, `The approval failed. If ${email} is still superadmin, run: superadmin:designate ${email} --revoke. ${failures.map(String).join(' | ')}`)
  }
}

export async function approveIdentityOf(email: string, password: string): Promise<void> {
  const { token } = await call<{ token: string }>('/auth/login', undefined, { email, password })
  const { data } = await call<{ data: { id: string } }>('/verification/status', token)
  await reviewAsAdmin(data.id, { decision: 'approve' })
}
