import api from './index'
interface PagesEnv {
  DB: D1Database
  ASSETS: Fetcher
}
export default {
  fetch(request: Request, env: PagesEnv) {
    return new URL(request.url).pathname.startsWith('/api/')
      ? api.fetch(request, env)
      : env.ASSETS.fetch(request)
  },
}
