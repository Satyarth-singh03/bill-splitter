interface Env {
  API: Fetcher
}

export const onRequest: PagesFunction<Env> = (context) => {
  return context.env.API.fetch(context.request)
}
