// 運営用。公開済み記事の ID を指定。--send を付けない限り送らない。
import { connect } from 'node:http2';
import { createClient } from '@supabase/supabase-js';
const [kind, id, flag] = process.argv.slice(2);
if (!['news', 'feature'].includes(kind) || !id) throw Error('news または feature と記事IDが必要です');
const env = process.env;
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data } = await db.from('catalog').select('payload').single().throwOnError();
const item = data.payload[kind === 'news' ? 'NEWS' : 'FEATURES'].find((x) => x.id === id);
if (!item || !(Date.parse(item.publishedAt) <= Date.now())) throw Error('公開済みの記事がありません');
const targets = [...item.groupIds, ...(item.memberIds ?? [])];
const title = '推しLOG97',
  body = item.title;
async function send({ platform, token }) {
  if (platform === 'android') {
    const res = await fetch('https://fcm.googleapis.com/v1/projects/' + env.FIREBASE_PROJECT + '/messages:send', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.FCM_ACCESS_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: { token, notification: { title, body } } }),
    });
    if (!res.ok) throw Error('配信失敗');
  } else {
    const session = connect(env.APNS_SANDBOX === '1' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com');
    try {
      await new Promise((resolve, reject) => {
        session.on('error', reject);
        const req = session.request({
          ':method': 'POST',
          ':path': '/3/device/' + token,
          authorization: 'bearer ' + env.APNS_TOKEN,
          'apns-topic': 'jp.gaku97.oshilog',
          'apns-push-type': 'alert',
        });
        req.on('error', reject).on('response', (h) => (h[':status'] === 200 ? resolve() : reject(Error('配信失敗'))));
        req.resume();
        req.end(JSON.stringify({ aps: { alert: { title, body }, sound: 'default' } }));
      });
    } finally {
      session.close();
    }
  }
}
let count = 0,
  failed = 0;
for (let i = 0; ; i += 250) {
  let query = db
    .from('devices')
    .select('platform,token')
    .eq(kind, true)
    .order('token')
    .range(i, i + 249);
  if (kind === 'news') query = query.overlaps('targets', targets);
  const { data: devices } = await query.throwOnError();
  count += devices.length;
  if (flag === '--send')
    for (const device of devices)
      try {
        await send(device);
      } catch {
        failed++;
      }
  if (devices.length < 250) break;
}
console.log(flag === '--send' ? '配信処理' : '送信なし', '対象', count, '失敗', failed);
if (failed) process.exitCode = 1;
