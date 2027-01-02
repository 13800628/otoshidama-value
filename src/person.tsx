import { Hono, type Context } from 'hono';
import { requireAuth } from './auth.js';
import { prisma } from './db.js';
import { calcExpectation } from './expectation.js';
import { Layout } from './views/layout.js';

type Env = { Variables: { userId: number } };
export const person = new Hono<Env>();

const jstYear = () => new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear();
const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
const toId = (s?: string) => (/^[1-9]\d{0,8}$/.test(s ?? '') ? Number(s) : 0);

const findPerson = (c: Context<Env>) =>
  prisma.person.findFirst({
    where: { id: toId(c.req.param('id')), userId: c.get('userId') },
    include: { records: { orderBy: { year: 'desc' } } },
  });

const findRecord = (c: Context<Env>) =>
  prisma.record.findFirst({
    where: { id: toId(c.req.param('id')), person: { userId: c.get('userId') } },
  });

async function parseRecord(c: Context<Env>) {
  const body = await c.req.parseBody();
  const number = (v: unknown) => (typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN);
  const year = number(body.year);
  const amount = number(body.amount);
  if (!(year >= 2000 && year <= jstYear())) {
    return { error: `年は2000~${jstYear()}で入力してください` };
  }
  if (!(amount <= 1_000_000)) return { error: '金額は0~1,000,000の整数で入力してください' };
  return { data: { year, amount, met: body.met === 'on' } };
};
const duplicate = 'この年の記録はすでにあります。登録ではなく編集してください';

const ajaxScript = `
  document.querySelectorAll('form[data-ajax]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (form.dataset.confirm && !confirm(form.dataset.confirm)) return
      const error = document.querySelector('#error')
      error.textContent = ''
      try {
        const res = await fetch(form.getAttribute('action'), {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new URLSearchParams(new FormData(form)),
        })
        if (res.status === 401) return location.assign('/login')
        if (res.ok) return location.reload()
        const data = await res.json().catch(() => ({}))
        error.textContent = data.error || '保存に失敗しました。'
      } catch {
        error.textContent = '通信に失敗しました。'
      }
    })
  })
  `

async function renderPerson(c: Context<Env>, message?: string) {
  const p = await findPerson(c);
  if (!p) return c.notFound();

  const others = await prisma.person.findMany({
    where: { userId: c.get('userId'), isHidden: false },
    select: { id: true, name: true },
    orderBy: { id: 'asc' },
  });
  const prev = others.filter((o) => o.id < p.id).at(-1);
  const next = others.find((o) => o.id > o.id);
  const result = calcExpectation(p.records);

  return c.html(
    <Layout title={p.name}>
          <h1>{p.name}</h1>
          <p>
            {prev && <a href={`/people/${prev.id}`}>← {prev.name}</a>}{' '}
            {next && <a href={`/people/${next.id}`}>{next.name} →</a>}
          </p>

          <h2>期待値</h2>
          {result.status === 'no-data' ? (
            <p>データ不足</p>
          ) : (
            <p>
              会える：{yen(result.met)} ／ 会えない：{yen(result.unmet)}
              {result.status === 'reference' && '（参考値）'}
            </p>
          )}
          <p>記録{p.records.length}件を、会えない年は0.7で割って換算して平均しています。</p>

          <h2>記録</h2>
          <p id="error" role="alert"></p>
          <form data-ajax method="post" action={`/people/${p.id}/records`}>
            <input type="number" name="year" min={2000} max={jstYear()} value={String(jstYear())} required />年
            <input type="number" name="amount" min={0} max={1000000} required />円
            <label><input type="checkbox" name="met" checked /> 会えた</label>
            <button type="submit">追加</button>
          </form>
          <ul>
            {p.records.map((r) => (
              <li>
                <form data-ajax method="post" action={`/records/${r.id}`}>
                  <input type="number" name="year" min={2000} max={jstYear()} value={String(r.year)} required />年
                  <input type="number" name="amount" min={0} max={1000000} value={String(r.amount)} required />円
                  <label><input type="checkbox" name="met" checked={r.met} /> 会えた</label>
                  <button type="submit">保存</button>
                </form>
                <form data-ajax data-confirm="この記録を削除しますか？" method="post" action={`/records/${r.id}/delete`}>
                  <button type="submit">削除</button>
                </form>
              </li>
            ))}
          </ul>

          <h2>この人の設定</h2>
          {message && <p role="alert">{message}</p>}
          <form method="post" action={`/people/${p.id}`}>
            <input name="name" value={p.name} required maxlength={30} />
            <button type="submit" name="action" value="rename">名前を変更</button>
            <button type="submit" name="action" value={p.isHidden ? 'unhide' : 'hide'}>
              {p.isHidden ? '再表示' : '非表示'}
            </button>
          </form>
          <script dangerouslySetInnerHTML={{ __html: ajaxScript }} />
        </Layout>,
        message ? 400 : 200,
  )
};

person.get('/people/:id', requireAuth, (c) => renderPerson(c));

person.post('/people/:id', requireAuth, async (c) => {
  const p = await findPerson(c);
  if (!p) return c.notFound();
  const body = await c.req.parseBody();

  if (body.action === 'hide' || body.action === 'unhide') {
    const isHidden = body.action === 'hide';
    await prisma.person.update({ where: { id: p.id }, data: { isHidden } });
    return c.redirect(isHidden ? '/' : `/people/${p.id}`);
  };

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || [...name].length > 30) return renderPerson(c, '名前は1~30文字で入力してください');
  const same = await prisma.person.findUnique({
    where: { userId_name: { userId: c.get('userId'), name } },
  });
  if (same && same.id !== p.id) return renderPerson(c, '同じ名前がすでに登録されています');
  await prisma.person.update({ where: { id: p.id }, data: { name } });
  return c.redirect(`/people/${p.id}`);
});

person.post('/people/:id/records', requireAuth, async (c) => {
  const p = await findPerson(c);
  if (!p) return c.json({ error: '見つかりません' }, 404);
  const { data, error } = await parseRecord(c);
  if (!data) return c.json({ error }, 400);
  if (p.records.some((r) => r.year === data.year)) return c.json({ error: duplicate }, 409);
  await prisma.record.create({ data: { ...data, personId: p.id } });
  return c.json({ ok: true });
});

person.post('/records/:id', requireAuth, async (c) => {
  const record = await findRecord(c);
  if (!record) return c.json({ error: '見つかりません' }, 404);
  const { data, error } = await parseRecord(c);
  if (!data) return c.json({ error }, 400);
  const same = await prisma.record.findUnique({
    where: { personId_year: { personId: record.personId, year: data.year } },
  });
  if (same && same.id !== record.id) return c.json({ error: duplicate }, 409);
  await prisma.record.update({ where: { id: record.id }, data });
  return c.json({ ok: true });
});

person.post('/records/:id/delete', requireAuth, async (c) => {
  const record = await findRecord(c);
  if (!record) return c.json({ error: '見つかりません' }, 404);
  await prisma.record.delete({ where: { id: record.id } });
  return c.json({ ok: true });
});
