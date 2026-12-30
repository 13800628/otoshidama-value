import { serve } from "@hono/node-server";
import { Hono } from "hono";

const app = new Hono();

app.get("/", (c) =>
  c.html(
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <title>お年玉期待値アプリ</title>
      </head>
      <body>
        <h1>お年玉期待値アプリ</h1>
      </body>
    </html>,
  ),
);

serve({ fetch: app.fetch, port: 3000 });
console.log("http://localhost:3000");
