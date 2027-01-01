import type { Child } from "hono/jsx";

export const Layout = ({ title, children }: { title: string; children?: Child }) => (
  <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title} | お年玉期待値アプリ</title>
      </head>
      <body>
        <nav>
          <a href="/">ホーム</a> <a href="/history">振り返り</a>
        </nav>
        {children}
      </body>
    </html>
)
