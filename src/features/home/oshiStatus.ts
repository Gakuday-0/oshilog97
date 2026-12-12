/**
 * ホームの「あなたの推し」に出す近況の計算（画面によらない）。
 * 「最後に会った日」と「前回の参戦（グループ）」を分ける：
 *   会った ＝ 参戦記録でその人を推した（memberIds）／その人とチェキを撮った（chekiByMember・チェキのメンバー）
 *   前回の参戦（グループ）＝ その人が当時いたグループを見ただけ（本人に会ったかはわからない）
 */
import { daysBetween, daysUntilBirthday } from '../../domain/date';
import { groupOn, isCurrentMemberOf } from '../../domain/member';
import type { AttendanceRecord, Cheki, Group, ID, ISODate, Member, OshiEntry, OshiLevel } from '../../domain/types';
import type { OshiTargets } from '../mypage/shared';

export interface ActivityLog {
  records: AttendanceRecord[];
  chekis: Cheki[];
}

/** 近況の1項目（「誕生日 あと5日 12/14」など） */
export interface OshiFact {
  label: string;
  value: string;
  sub?: string;
  /** 今日のこと（誕生日の当日など）。アクセントの色で示す */
  today?: boolean;
}

export interface OshiView {
  entryId: ID;
  level: OshiLevel;
  kind: 'member' | 'group';
  name: string;
  /** メンバーカラー（メンバーのとき） */
  color?: string;
  /** メンバーなら所属グループ、グループなら「グループ」 */
  sub: string;
  to: string;
  facts: OshiFact[];
  /** 一覧の1行に出す短い近況 */
  brief: string;
  /** メンバーのとき、このメンバーの ID（誕生日の一覧の印に使う） */
  memberId?: ID;
}

const latest = (dates: ISODate[]): ISODate | undefined => dates.reduce<ISODate | undefined>((a, d) => (!a || d > a ? d : a), undefined);

/** 本人に会った最後の日（推した記録・チェキを撮った記録・チェキ） */
export function lastMetDate(memberId: ID, log: ActivityLog, today: ISODate): ISODate | undefined {
  const fromRecords = log.records
    .filter((r) => r.date <= today && (r.memberIds.includes(memberId) || r.chekiShots.some((c) => c.memberIds.includes(memberId) && c.count > 0)))
    .map((r) => r.date);
  const fromChekis = log.chekis.filter((c) => c.takenOn <= today && c.memberIds.includes(memberId)).map((c) => c.takenOn);
  return latest([...fromRecords, ...fromChekis]);
}

/** そのメンバーが当時いたグループを見た最後の日（本人に会ったとは限らない） */
export function lastGroupAttendanceOfMember(m: Member, log: ActivityLog, today: ISODate): ISODate | undefined {
  return latest(log.records.filter((r) => r.date <= today && r.groupIds.includes(groupOn(m, r.date))).map((r) => r.date));
}

/** そのグループを見た最後の日 */
export function lastGroupAttendance(groupId: ID, log: ActivityLog, today: ISODate): ISODate | undefined {
  return latest(log.records.filter((r) => r.date <= today && r.groupIds.includes(groupId)).map((r) => r.date));
}

/** 今年 → 「12/6」、それより前 → 「2025/12/6」 */
export function shortDate(d: ISODate, today: ISODate): string {
  const [y, m, day] = d.split('-').map(Number);
  return d.slice(0, 4) === today.slice(0, 4) ? `${m}/${day}` : `${y}/${m}/${day}`;
}

function ago(d: ISODate, today: ISODate): string {
  const n = daysBetween(d, today);
  return n <= 0 ? '今日' : `${n}日前`;
}

function memberView(e: OshiEntry, m: Member, t: OshiTargets, log: ActivityLog | undefined, today: ISODate): OshiView {
  const facts: OshiFact[] = [];
  const brief: string[] = [];
  if (m.birthday) {
    const n = daysUntilBirthday(today, m.birthday.month, m.birthday.day);
    facts.push({ label: '誕生日', value: n === 0 ? '今日' : `あと${n}日`, sub: `${m.birthday.month}/${m.birthday.day}`, today: n === 0 });
    if (n === 0) brief.push('今日が誕生日');
    else if (n <= 31) brief.push(`誕生日まであと${n}日`);
  }
  if (!log) {
    facts.push({ label: '最後に会った日', value: '—' });
  } else {
    const met = lastMetDate(m.id, log, today);
    const seen = met ? undefined : lastGroupAttendanceOfMember(m, log, today);
    if (met) {
      facts.push({ label: '最後に会った日', value: ago(met, today), sub: shortDate(met, today) });
      brief.push(`最後に会った日 ${shortDate(met, today)}`);
    } else if (seen) {
      facts.push({ label: '前回の参戦（グループ）', value: ago(seen, today), sub: shortDate(seen, today) });
      brief.push(`前回の参戦（グループ） ${shortDate(seen, today)}`);
    } else {
      facts.push({ label: '最後に会った日', value: 'まだ記録なし' });
    }
  }
  const g = t.groups.get(m.groupId);
  return {
    entryId: e.id,
    level: e.level,
    kind: 'member',
    name: m.name,
    color: m.color.hex,
    sub: `${g?.name ?? ''}${m.status === 'graduated' ? '（卒業）' : ''}`,
    to: `/directory/members/${m.id}`,
    facts,
    brief: brief.join('・'),
    memberId: m.id,
  };
}

function groupView(e: OshiEntry, g: Group, log: ActivityLog | undefined, upcoming: { member: Member; inDays: number }[], today: ISODate): OshiView {
  const facts: OshiFact[] = [];
  const brief: string[] = [];
  if (!log) {
    facts.push({ label: '前回の参戦', value: '—' });
  } else {
    const last = lastGroupAttendance(g.id, log, today);
    facts.push(last ? { label: '前回の参戦', value: ago(last, today), sub: shortDate(last, today) } : { label: '前回の参戦', value: 'まだ記録なし' });
    brief.push(last ? `前回の参戦 ${shortDate(last, today)}` : 'まだ参戦の記録なし');
  }
  // メンバーの誕生日が近ければそれを、なければ今年の参戦の回数
  const bd = upcoming.find((x) => isCurrentMemberOf(x.member, g.id));
  if (bd) {
    facts.push({ label: 'メンバーの誕生日', value: bd.inDays === 0 ? '今日' : `あと${bd.inDays}日`, sub: bd.member.name, today: bd.inDays === 0 });
    brief.push(bd.inDays === 0 ? `今日は${bd.member.name}の誕生日` : `${bd.member.name}の誕生日まであと${bd.inDays}日`);
  } else if (log) {
    const year = today.slice(0, 4);
    const n = log.records.filter((r) => r.date <= today && r.date.startsWith(year) && r.groupIds.includes(g.id)).length;
    facts.push({ label: `${Number(year)}年の参戦`, value: `${n}回` });
  }
  return { entryId: e.id, level: e.level, kind: 'group', name: g.name, sub: 'グループ', to: `/directory/groups/${g.id}`, facts, brief: brief.join('・') };
}

/**
 * ホームに出す推しの近況。
 * featured：最推し（メンバー1人・グループ1組まで）。最推しがいなければ、いちばん上の1件
 * others：そのほかの推し（「気になる」は出さない）を3件まで
 */
export function buildOshiViews(
  t: OshiTargets,
  log: ActivityLog | undefined,
  upcoming: { member: Member; inDays: number }[],
  today: ISODate,
): { featured: OshiView[]; others: OshiView[]; total: number } {
  const views: OshiView[] = [];
  for (const e of t.oshi) {
    if (e.targetType === 'member') {
      const m = t.members.get(e.targetId);
      if (m) views.push(memberView(e, m, t, log, today));
    } else {
      const g = t.groups.get(e.targetId);
      if (g) views.push(groupView(e, g, log, upcoming, today));
    }
  }
  const mains = views.filter((v) => v.level === 'main');
  const featured = mains.length ? mains : views.slice(0, 1);
  const others = views.filter((v) => !featured.includes(v) && v.level !== 'interested').slice(0, 3);
  return { featured, others, total: views.length };
}
