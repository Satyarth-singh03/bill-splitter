import { Hono } from 'hono'
import { handleError, handleNotFound } from './errors'
import { homesRoutes } from './routes/homes'

const app = new Hono<{ Bindings: Env }>()

app.onError(handleError)
app.notFound(handleNotFound)

app.get('/api/health', (c) => c.json({ status: 'ok' }))
app.route('/', homesRoutes)

export default app
