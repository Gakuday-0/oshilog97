/**
 * 名鑑の仮データ。すべて架空（実在のグループ・人物・会社・会場ではない）。
 * 住所は実在の町名までにとどめ、番地・建物名は書かない（「（仮）」付き）。
 * リンク先はすべて example.com（実在のアカウントにつながらないように）。
 */
import type { Agency, Group, Member, MemberColor, OfficialLink, Venue } from '../../domain/types';

const C: Record<string, MemberColor> = {
  赤: { name: '赤', hex: '#D0202E' },
  ピンク: { name: 'ピンク', hex: '#E0457F' },
  オレンジ: { name: 'オレンジ', hex: '#EC7A1C' },
  黄: { name: '黄', hex: '#F5C400' },
  緑: { name: '緑', hex: '#1E9A55' },
  水色: { name: '水色', hex: '#22A6D9' },
  青: { name: '青', hex: '#2A55D4' },
  紫: { name: '紫', hex: '#7A45C4' },
};

const ex = (path: string) => `https://example.com/oshilog97/${path}`;
function links(slug: string, kinds: OfficialLink['kind'][]): OfficialLink[] {
  return kinds.map((kind) => ({ kind, url: ex(`${kind}/${slug}`) }));
}

export const AGENCIES: Agency[] = [
  { id: 'a1', name: 'スタジオ鉄塔', kana: 'すたじおてっとう', prefectureId: 'aichi', address: '愛知県名古屋市中区錦三丁目（仮）', foundedYear: 2019, description: '名古屋・栄を拠点にするアイドル事務所（架空）。定期公演と育成に力を入れている。', links: links('studio-tetto', ['website', 'x']) },
  { id: 'a2', name: 'オフィス・ミルフィーユ', kana: 'おふぃすみるふぃーゆ', prefectureId: 'aichi', address: '愛知県名古屋市中区大須二丁目（仮）', foundedYear: 2020, description: '大須の小さな事務所（架空）。ライブハウス出身のスタッフが運営している。', links: links('millefeuille', ['website', 'x']) },
  { id: 'a3', name: '東海ポップ企画', kana: 'とうかいぽっぷきかく', prefectureId: 'aichi', address: '愛知県名古屋市東区泉一丁目（仮）', foundedYear: 2018, description: '音楽制作会社のアイドル部門（架空）。クラブ系の楽曲が多い。', links: links('tokai-pop', ['website']) },
  { id: 'a4', name: '清流エンタテインメント', kana: 'せいりゅうえんたていんめんと', prefectureId: 'gifu', address: '岐阜県岐阜市神田町（仮）', foundedYear: 2021, description: '岐阜の商店街と組んで活動する事務所（架空）。', links: links('seiryu', ['website', 'x', 'instagram']) },
  { id: 'a5', name: '伊勢湾ライブ合同会社', kana: 'いせわんらいぶごうどうがいしゃ', prefectureId: 'mie', address: '三重県四日市市諏訪栄町（仮）', foundedYear: 2022, description: '三重県北部のイベント制作会社（架空）。', links: links('isewan-live', ['website']) },
  { id: 'a6', name: '茶ノ間プロダクション', kana: 'ちゃのまぷろだくしょん', prefectureId: 'shizuoka', address: '静岡県静岡市葵区七間町（仮）', foundedYear: 2017, description: '静岡市の芸能事務所（架空）。', links: links('chanoma', ['website', 'x']) },
];

export const GROUPS: Group[] = [
  { id: 'g1', name: 'あおぞらメトロノーム', kana: 'あおぞらめとろのーむ', agencyId: 'a1', prefectureId: 'aichi', formedOn: '2023-04-01', status: 'active', genres: ['王道', '青春'], description: '「毎日の拍子に、青空を」がテーマの5人組（架空）。栄で月2回の定期公演を続けている。', links: links('aozora-metronome', ['website', 'x', 'youtube', 'tiktok', 'shop']) },
  { id: 'g2', name: '月曜日のプリズム', kana: 'げつようびのぷりずむ', agencyId: 'a2', prefectureId: 'aichi', formedOn: '2022-10-10', status: 'active', genres: ['エモ', 'ギターロック'], description: '週のはじまりに聴きたい歌を届ける4人組（架空）。今池の定期公演が中心。', links: links('monday-prism', ['website', 'x', 'youtube']) },
  { id: 'g3', name: 'NEON LANTERN', kana: 'ねおんらんたん', agencyId: 'a3', prefectureId: 'aichi', formedOn: '2024-02-14', status: 'active', genres: ['EDM', 'クール'], description: 'クラブミュージックで踊る4人組（架空）。名駅の会場での企画が多い。', links: links('neon-lantern', ['website', 'x', 'instagram', 'tiktok']) },
  { id: 'g4', name: '鉄塔シンフォニア', kana: 'てっとうしんふぉにあ', agencyId: 'a1', prefectureId: 'aichi', formedOn: '2021-07-07', status: 'active', genres: ['正統派', 'ストリングス'], description: '弦の音を取り入れた楽曲が特徴の5人組（架空）。2026年に結成5周年。', links: links('tetto-symphonia', ['website', 'x', 'youtube']) },
  { id: 'g5', name: 'ひだまりレコード', kana: 'ひだまりれこーど', prefectureId: 'aichi', formedOn: '2025-03-21', status: 'active', genres: ['アイドルポップ'], description: 'メンバー自身で企画・運営する3人組（架空・事務所なし）。', links: links('hidamari-record', ['x', 'tiktok']) },
  { id: 'g6', name: '柳ヶ瀬すぴか', kana: 'やながせすぴか', agencyId: 'a4', prefectureId: 'gifu', formedOn: '2023-09-01', status: 'active', genres: ['ご当地', '元気'], description: '岐阜・柳ヶ瀬の商店街を盛り上げる4人組（架空）。', links: links('yanagase-spica', ['website', 'x', 'instagram']) },
  { id: 'g7', name: 'いせのうみ。', kana: 'いせのうみ', agencyId: 'a5', prefectureId: 'mie', formedOn: '2024-06-01', status: 'active', genres: ['ご当地', '海'], description: '三重の海をテーマにした4人組（架空）。', links: links('isenoumi', ['website', 'x']) },
  { id: 'g8', name: '茶畑ノイズ', kana: 'ちゃばたけのいず', agencyId: 'a6', prefectureId: 'shizuoka', formedOn: '2022-05-05', status: 'hiatus', genres: ['ロック'], description: '静岡のロック系3人組（架空）。2026年9月から活動休止中。', links: links('chabatake-noise', ['website', 'x']) },
];

type M = [id: string, groupId: string, name: string, kana: string, color: keyof typeof C, bday: [number, number], hometown: string, joinedOn?: string, status?: Member['status']];
const MEMBER_ROWS: M[] = [
  ['m101', 'g1', '天野 そら', 'あまの そら', '青', [12, 14], '愛知県'],
  ['m102', 'g1', '春日井 りこ', 'かすがい りこ', 'ピンク', [3, 3], '愛知県'],
  ['m103', 'g1', '七瀬 みゆ', 'ななせ みゆ', '黄', [12, 24], '岐阜県'],
  ['m104', 'g1', '白鳥 かのん', 'しらとり かのん', '緑', [8, 8], '愛知県', '2024-01-10'],
  ['m105', 'g1', '宮下 ひなた', 'みやした ひなた', '紫', [5, 30], '三重県', '2025-11-01'],
  ['m106', 'g1', '東條 ゆあ', 'とうじょう ゆあ', '赤', [1, 15], '愛知県', '2023-04-01', 'graduated'],
  ['m201', 'g2', '宵宮 ねね', 'よいみや ねね', '紫', [12, 9], '愛知県'],
  ['m202', 'g2', '灯 まひる', 'あかり まひる', 'オレンジ', [2, 11], '静岡県'],
  ['m203', 'g2', '結城 るか', 'ゆうき るか', '水色', [12, 20], '愛知県'],
  ['m204', 'g2', '深森 しずく', 'ふかもり しずく', '緑', [10, 1], '愛知県'],
  ['m301', 'g3', 'KAREN', 'かれん', '赤', [7, 21], '愛知県'],
  ['m302', 'g3', 'MIO', 'みお', '水色', [12, 16], '愛知県'],
  ['m303', 'g3', 'SAYA', 'さや', '紫', [4, 4], '岐阜県'],
  ['m304', 'g3', 'NORA', 'のら', '黄', [1, 8], '愛知県'],
  ['m401', 'g4', '錦 ことね', 'にしき ことね', '赤', [6, 6], '愛知県'],
  ['m402', 'g4', '高岳 あんず', 'たかおか あんず', 'オレンジ', [1, 28], '愛知県'],
  ['m403', 'g4', '久屋 ゆめ', 'ひさや ゆめ', 'ピンク', [11, 11], '愛知県'],
  ['m404', 'g4', '千種 しの', 'ちくさ しの', '青', [2, 2], '愛知県'],
  ['m405', 'g4', '葵 れい', 'あおい れい', '水色', [9, 19], '三重県'],
  ['m501', 'g5', '小春 つむぎ', 'こはる つむぎ', 'オレンジ', [1, 22], '愛知県'],
  ['m502', 'g5', '野々村 えま', 'ののむら えま', '緑', [12, 11], '愛知県'],
  ['m503', 'g5', '森 ちさと', 'もり ちさと', 'ピンク', [7, 1], '愛知県'],
  ['m601', 'g6', '長良 あゆ', 'ながら あゆ', '水色', [6, 1], '岐阜県'],
  ['m602', 'g6', '金華 みこと', 'きんか みこと', '黄', [2, 18], '岐阜県'],
  ['m603', 'g6', '鵜飼 ほのか', 'うかい ほのか', '赤', [5, 11], '岐阜県'],
  ['m604', 'g6', '美濃 ここ', 'みの ここ', 'ピンク', [10, 10], '岐阜県'],
  ['m701', 'g7', '鳥羽 らん', 'とば らん', '青', [3, 15], '三重県'],
  ['m702', 'g7', '志摩 うい', 'しま うい', 'ピンク', [12, 12], '三重県'],
  ['m703', 'g7', '伊賀 さくら', 'いが さくら', '緑', [4, 20], '三重県'],
  ['m704', 'g7', '桑名 ひより', 'くわな ひより', 'オレンジ', [8, 24], '三重県'],
  ['m801', 'g8', '牧之原 みどり', 'まきのはら みどり', '緑', [5, 2], '静岡県'],
  ['m802', 'g8', '清水 あお', 'しみず あお', '青', [11, 3], '静岡県'],
  ['m803', 'g8', '駿河 なぎ', 'するが なぎ', '紫', [1, 30], '静岡県'],
];

const PROFILE_HINTS = [
  '好きな食べ物は味噌カツ。MCでは話が長くなりがち。',
  '歌の練習を毎朝欠かさない努力家。特技はけん玉。',
  'ダンスの振り付けも担当。休日はカフェめぐり。',
  '写真が趣味で、メンバーのオフショット担当。',
  '低音のハモリが得意。好きな季節は冬。',
  '物販ではいつも最後まで笑顔。好きな色は自分のメンバーカラー。',
];

/** 卒業した日（見本） */
const LEFT_ON: Record<string, string> = { m106: '2025-08-31' };

export const MEMBERS: Member[] = MEMBER_ROWS.map(([id, groupId, name, kana, color, [month, day], hometown, joinedOn, status], i) => ({
  id,
  groupId,
  affiliations: [
    {
      groupId,
      role: 'member' as const,
      from: joinedOn ?? GROUPS.find((g) => g.id === groupId)?.formedOn,
      ...(status === 'graduated' ? { to: LEFT_ON[id] ?? '2025-03-31', endReason: 'graduated' as const } : {}),
    },
  ],
  name,
  kana,
  color: C[color]!,
  birthday: { month, day },
  hometown,
  joinedOn: joinedOn ?? GROUPS.find((g) => g.id === groupId)?.formedOn,
  status: status ?? 'active',
  profile: `${PROFILE_HINTS[i % PROFILE_HINTS.length]}（架空のプロフィール）`,
  links: links(`member-${id}`, i % 3 === 0 ? ['x', 'instagram', 'tiktok'] : ['x', 'instagram']),
}));

export const VENUES: Venue[] = [
  { id: 'v1', name: '栄ボックスホール', kana: 'さかえぼっくすほーる', prefectureId: 'aichi', city: '名古屋市中区', address: '愛知県名古屋市中区栄三丁目（仮）', capacity: 250, access: '地下鉄「栄」駅から徒歩5分（仮）', description: '定期公演がよく開かれる地下1階の会場（架空）。ドリンク代が別にかかる。', links: links('venue-v1', ['website', 'x']) },
  { id: 'v2', name: '大須サブウェイシアター', kana: 'おおすさぶうぇいしあたー', prefectureId: 'aichi', city: '名古屋市中区', address: '愛知県名古屋市中区大須三丁目（仮）', capacity: 150, access: '地下鉄「上前津」駅から徒歩3分（仮）', description: '商店街の中にある小さな会場（架空）。', links: links('venue-v2', ['website']) },
  { id: 'v3', name: '今池ガレージ', kana: 'いまいけがれーじ', prefectureId: 'aichi', city: '名古屋市千種区', address: '愛知県名古屋市千種区今池一丁目（仮）', capacity: 200, access: '地下鉄「今池」駅から徒歩2分（仮）', description: 'バンドとアイドルの対バンが多い会場（架空）。', links: links('venue-v3', ['website', 'x']) },
  { id: 'v4', name: '金山ブリッジホール', kana: 'かなやまぶりっじほーる', prefectureId: 'aichi', city: '名古屋市中区', address: '愛知県名古屋市中区金山一丁目（仮）', capacity: 300, access: '「金山」駅から徒歩4分（仮）', description: '合同ライブの会場として使われる中規模の会場（架空）。', links: links('venue-v4', ['website']) },
  { id: 'v5', name: '新栄ルーフトップ', kana: 'しんさかえるーふとっぷ', prefectureId: 'aichi', city: '名古屋市中区', address: '愛知県名古屋市中区新栄一丁目（仮）', capacity: 120, access: '地下鉄「新栄町」駅から徒歩3分（仮）', description: 'ビルの最上階にある小さな会場（架空）。', links: links('venue-v5', ['website', 'x']) },
  { id: 'v6', name: '名駅サウンドラボ', kana: 'めいえきさうんどらぼ', prefectureId: 'aichi', city: '名古屋市中村区', address: '愛知県名古屋市中村区名駅四丁目（仮）', capacity: 350, access: '「名古屋」駅から徒歩6分（仮）', description: '音響に定評のある会場（架空）。周年ライブでよく使われる。', links: links('venue-v6', ['website', 'x', 'instagram']) },
  { id: 'v7', name: '柳ヶ瀬ステージ', kana: 'やながせすてーじ', prefectureId: 'gifu', city: '岐阜市', address: '岐阜県岐阜市柳ケ瀬通（仮）', capacity: 180, access: '名鉄「岐阜」駅から徒歩10分（仮）', description: '商店街の空き店舗を改装した会場（架空）。', links: links('venue-v7', ['website']) },
  { id: 'v8', name: '四日市ポートホール', kana: 'よっかいちぽーとほーる', prefectureId: 'mie', city: '四日市市', address: '三重県四日市市安島（仮）', capacity: 220, access: '近鉄「四日市」駅から徒歩5分（仮）', description: '三重県北部のライブの拠点（架空）。', links: links('venue-v8', ['website', 'x']) },
  { id: 'v9', name: '静岡七間町ベース', kana: 'しずおかしちけんちょうべーす', prefectureId: 'shizuoka', city: '静岡市葵区', address: '静岡県静岡市葵区七間町（仮）', capacity: 200, access: 'JR「静岡」駅から徒歩12分（仮）', description: '静岡のバンド・アイドルが集まる会場（架空）。', links: links('venue-v9', ['website']) },
];
