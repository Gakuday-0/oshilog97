import { App } from '@capacitor/app';
import { createClient } from '@supabase/supabase-js';
import { isNative } from '../../lib/platform';
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env;
export const cloud = url && key ? createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: !isNative() } }) : null;
export async function authLinks() {
  if (!cloud || !isNative()) return;

  const handle = async ({ url }: { url: string }) => {
    if (!url.startsWith('jp.gaku97.oshilog://auth?')) return;
    const code = new URL(url).searchParams.get('code');
    if (!code) return;
    const { error } = await cloud!.auth.exchangeCodeForSession(code);
    if (!error) location.hash = '/mypage/account';
    const { Browser } = await import('@capacitor/browser');
    await Browser.close().catch(() => {});
  };
  await App.addListener('appUrlOpen', handle);
  const initial = await App.getLaunchUrl();
  if (initial) await handle(initial);
}
export async function login(provider: 'apple' | 'google') {
  const { data, error } = await cloud!.auth.signInWithOAuth({
    provider,
    options: { redirectTo: isNative() ? 'jp.gaku97.oshilog://auth' : location.origin + location.pathname, skipBrowserRedirect: isNative() },
  });
  if (error) throw error;
  if (isNative()) await (await import('@capacitor/browser')).Browser.open({ url: data.url });
}
export async function head() {
  const { data, error } = await cloud!.from('sync_heads').select('version,saved_at').maybeSingle();
  if (error) throw error;
  return data as { version: string; saved_at: string } | null;
}
export async function upload(uid: string, previous: string | undefined, text: string) {
  const version = crypto.randomUUID();
  const bucket = cloud!.storage.from('oshi-private');
  const path = uid + '/' + version;
  const { error } = await bucket.upload(path, new Blob([text], { type: 'application/json' }));
  if (error) throw error;
  const table = cloud!.from('sync_heads');
  const query = previous
    ? table.update({ version, saved_at: new Date().toISOString() }).eq('version', previous).eq('user_id', uid)
    : table.insert({ version, user_id: uid });
  const saved = await query.select().single();
  if (saved.error) {
    // 応答を失った場合も、現行版になったファイルは消さない。
    const latest = await head();
    if (latest?.version === version) return;
    await bucket.remove([path]);
    throw new Error('別の端末で更新された可能性があります。再読み込みしてください');
  }
  if (previous) await bucket.remove([uid + '/' + previous]);
}
export async function download(uid: string, version: string) {
  const { data, error } = await cloud!.storage.from('oshi-private').download(uid + '/' + version);
  if (error) throw error;
  return data.text();
}
export async function deleteAccount(uid: string) {
  const bucket = cloud!.storage.from('oshi-private');
  for (;;) {
    const { data, error } = await bucket.list(uid);
    if (error) throw error;
    if (!data.length) break;
    const removed = await bucket.remove(data.map((f) => uid + '/' + f.name));
    if (removed.error || !removed.data?.length) throw Error();
  }
  const { error } = await cloud!.rpc('delete_my_account');
  if (error) throw error;
  await cloud!.auth.signOut({ scope: 'local' });
}
