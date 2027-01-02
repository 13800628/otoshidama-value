import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { auth, requireAuth } from './auth.js';
import { env } from './env.js';
import { home } from './home.js';
import { person } from './person.js';


export const app = new Hono();

app.use(csrf({ origin: env.appUrl }));
app.route('/', auth);
app.route('/', home);
app.route('/', person);

app.get('/', requireAuth, (c) =>
  c.html(
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <title>お年玉期待値アプリ</title>
      </head>
      <body>
        <h1>お年玉期待値アプリ</h1>
        <form method="post" action="/logout">
          <button type="submit">ログアウト</button>
        </form>
      </body>
    </html>,
  ),
)
