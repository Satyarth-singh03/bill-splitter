import { Hono } from 'hono'
import { handleError, handleNotFound } from './errors'
import { balancesRoutes } from './routes/balances'
import { billsRoutes } from './routes/bills'
import { homesRoutes } from './routes/homes'
import { paymentsRoutes } from './routes/payments'

const app = new Hono<{ Bindings: Env }>()

app.onError(handleError)
app.notFound(handleNotFound)

app.get('/api/health', (c) => c.json({ status: 'ok' }))
app.route('/', homesRoutes)
app.route('/', billsRoutes)
app.route('/', paymentsRoutes)
app.route('/', balancesRoutes)

export default app
