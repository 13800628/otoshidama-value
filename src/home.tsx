import { Hono, type Context } from 'hono'
import { requireAuth } from './auth.js'
import { prisma } from './db.js'
import { calcExpectation } from './expectation.js'
import { Layout } from './views/layout.js'

type Env = { Variables: { userId: number } };
export const home = new Hono<Env>();

const jstYear = () => new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear();
const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;

const toggleScript = `
  document.querySelector('#met').addEventListener('change', (e) => {
    const key = e.target.checked ? 'met' : 'unmet'
    document.querySelectorAll('[data-met]').forEach((el) => {
      el.textContent = Number(el.dataset[key]).toLocaleString('ja-JP') + '円'
    })
  })
  `;

const Amount = ({ met, unmet }: { met: number; unmet: number }) => (
  <span data-met={met} data-unmet={unmet}>{yen(met)}</span>
);

async function renderHome(c: Context<Env>, error?: string, name = '') {
  const next = jstYear() + 1;
  const q = Number(c.req.query('year'));
  const target = Number.isInteger(q) && q > 2000 && q <= next ? q : next;

  const people = await prisma.person.findMany({
    where: { userId: c.get('userId'), isHidden: false },
    include: { records: true },
    orderBy: { id: 'asc' },
  });
  // pは人の情報に記録の配列がついたもの
  // {id, userId, name, isHidden, isSample, records{id, personId, year, amount, met}}
  const rows = people.map((personDetails) => ({
    ...personDetails,
    // rはrecordsの一件分のこと
      result: calcExpectation(personDetails.records.filter((oneRecord) => oneRecord.year < target)),
    }))

  const total = { met: 0, unmet: 0 };
  let noData = 0;
  for (const { result } of rows) {
    if (result.status === 'no-data') noData++;
    else {
      total.met += result.met;
      total.unmet += result.unmet;
      }
  }
  return c.html(
      <Layout title="ホーム">
        <h1>{target}年のお正月</h1>
        <form method="get" action="/">
          <select name="year">
            {Array.from({ length: 5 }, (_, i) => next - i).map((y) => (
              <option value={String(y)} selected={y === target}>{y}年</option>
            ))}
          </select>
          <button type="submit">表示</button>
        </form>
        <label><input type="checkbox" id="met" checked /> 会える</label>
        <p>合計見込み：<Amount {...total} /></p>
        {noData > 0 && <p>データ不足の{noData}人は合計に含みません。</p>}
        <ul>
          {rows.map((p) => (
            <li>
              <a href={`/people/${p.id}`}>{p.name}</a>：
              {p.result.status === 'no-data' ? (
                'データ不足'
              ) : (
                <>
                  <Amount met={p.result.met} unmet={p.result.unmet} />
                  {p.result.status === 'reference' && '（参考値）'}
                </>
              )}
            </li>
          ))}
        </ul>
        <h2>人を追加</h2>
        {error && <p role="alert">{error}</p>}
        <form method="post" action="/people">
          <input name="name" value={name} required maxlength={30} />
          <button type="submit">追加</button>
        </form>
        <form method="post" action="/logout">
          <button type="submit">ログアウト</button>
        </form>
        <script dangerouslySetInnerHTML={{ __html: toggleScript }} />
      </Layout>,
      error ? 400 : 200,
    )
}

home.get('/', requireAuth, (c) => renderHome(c));

home.post('/people', requireAuth, async (c) => {
  const body = await c.req.parseBody();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || [...name].length > 30) {
    return renderHome(c, '名前は1~30文字で入力してください', name);
  }
  const userId = c.get('userId');
  const same = await prisma.person.findUnique({ where: { userId_name: { userId, name } } });
  if (same) {
    const message = same.isHidden
      ? '非表示の人と同じ名前です。振り返し画面から再表示操作をしてください'
      : '同じ名前の人がすでに登録されています'
    return renderHome(c, message, name);
  }
  await prisma.person.create({ data: { userId, name } });
  return c.redirect('/');
})
