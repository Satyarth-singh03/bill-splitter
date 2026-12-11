import { Hono } from 'hono'
import { optionalAuth } from './auth/middleware'
import { handleError, handleNotFound } from './errors'
import { activityRoutes } from './routes/activity'
import { authRoutes } from './routes/auth'
import { balancesRoutes } from './routes/balances'
import { billsRoutes } from './routes/bills'
import { homesRoutes } from './routes/homes'
import { invitationsRoutes } from './routes/invitations'
import { paymentsRoutes } from './routes/payments'
import type { AppVariables } from './types'

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>()

app.onError(handleError)
app.notFound(handleNotFound)

app.use('/api/*', optionalAuth)

app.get('/api/health', (c) => c.json({ status: 'ok' }))
app.route('/', authRoutes)
app.route('/', homesRoutes)
app.route('/', invitationsRoutes)
app.route('/', billsRoutes)
app.route('/', paymentsRoutes)
app.route('/', balancesRoutes)
app.route('/', activityRoutes)

export default app
