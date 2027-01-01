import { Hono } from 'hono'
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { prisma } from './db.js'
import { env } from './env.js'

const WEEK = 60 * 60 * 24 * 7;
const cookie = {
  path: '/',
  httpOnly: true,
  sameSite: 'Lax',
  secure: env.appUrl.startsWith('https://'),
} as const

export const requireAuth = createMiddleware<{ Variables: { userId: number } }>(async (c, next) => {
  const session = await getSignedCookie(c, env.cookieSecret, 'session');
  const [userId, expires] = (session || '').split('.').map(Number);
  if (!userId || !expires || expires < Date.now()) {
    if (c.req.header("Accept")?.includes('application/json')) {
      return c.json({ error: 'unauthorized' }, 401);
    }
    return c.redirect('login')
  }
  c.set('userId', userId);
  await next();
})

export const auth = new Hono();

auth.get('login', (c) =>
  c.html(
    <html lang="ja">
          <head>
            <meta charset="utf-8" />
            <title>ログイン | お年玉期待値アプリ</title>
          </head>
          <body>
            <h1>お年玉期待値アプリ</h1>
            <p>過去の記録から、次のお正月のお年玉の期待値を表示します。</p>
            <a href="/auth/github">GitHubでログイン</a>
          </body>
    </html>,
  ),
)

auth.get('/auth/github', (c) => {
  const state = crypto.randomUUID();
  setCookie(c, 'oauth_state', state, { ...cookie, maxAge: 600 });
  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', env.clientId);
  url.searchParams.set('reqirect_url', `${env.appUrl}/auth/github/callback`);
  url.searchParams.set('state', state);
  return c.redirect(url.toString());
})

auth.get('/auth/github/callback', async (c) => {
  const { code, state } = c.req.query();
  const saved = getCookie(c, 'oauth_state');
  deleteCookie(c, 'oauth_state', cookie);
  if (!code || !state || state !== saved) return c.redirect('/login');

  const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.clientId, client_secret: env.clientSecret, code }),
  });
  const { access_token } = (await tokenRes.json()) as { access_token?: string }
  if (!access_token) return c.redirect('/login');

  const userRes = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${access_token}`, 'User-Agent': 'otoshidama' },
  });
  if (!userRes.ok) return c.redirect('/login');
  const gh = (await userRes.json()) as { id: number; login: string };

  const user = await prisma.user.upsert({
    where: { githubId: String(gh.id) },
    update: { username: gh.login },
    create: { githubId: String(gh.id), username: gh.login },
  });

  const value = `${user.id}.${Date.now() + WEEK * 1000}`;
  await setSignedCookie(c, 'session', value, env.cookieSecret, { ...cookie, maxAge: WEEK });
  return c.redirect('/');
})

auth.post('/logout', (c) => {
  deleteCookie(c, 'session', cookie);
  return c.redirect('/login');
})
