import { useMemo } from 'react';
import { useQuery } from '../data/RepositoryProvider';
import type { Agency, Group, Member, Venue } from '../domain/types';

export interface DirectoryIndex {
  ready: boolean;
  groups: Group[];
  members: Member[]; // 卒業したメンバーも含む
  venues: Venue[];
  agencies: Agency[];
  group: (id: string | undefined) => Group | undefined;
  member: (id: string | undefined) => Member | undefined;
  venue: (id: string | undefined) => Venue | undefined;
  agency: (id: string | undefined) => Agency | undefined;
  /** メンバーカラー（チェキの仮の絵などに使う） */
  colorOf: (memberId: string) => string | undefined;
}

/** 名鑑の全件を名前引きできる形で持つ（記録の画面で ID → 名前を引くため） */
export function useDirectoryIndex(): DirectoryIndex {
  const { data } = useQuery(
    async (r) => {
      const [groups, members, venues, agencies] = await Promise.all([
        r.directory.listGroups(),
        r.directory.listMembers({ includeGraduated: true }),
        r.directory.listVenues(),
        r.directory.listAgencies(),
      ]);
      return { groups, members, venues, agencies };
    },
    [],
  );
  return useMemo(() => {
    const groups = data?.groups ?? [];
    const members = data?.members ?? [];
    const venues = data?.venues ?? [];
    const agencies = data?.agencies ?? [];
    const gm = new Map(groups.map((x) => [x.id, x]));
    const mm = new Map(members.map((x) => [x.id, x]));
    const vm = new Map(venues.map((x) => [x.id, x]));
    const am = new Map(agencies.map((x) => [x.id, x]));
    return {
      ready: !!data,
      groups,
      members,
      venues,
      agencies,
      group: (id) => (id ? gm.get(id) : undefined),
      member: (id) => (id ? mm.get(id) : undefined),
      venue: (id) => (id ? vm.get(id) : undefined),
      agency: (id) => (id ? am.get(id) : undefined),
      colorOf: (id) => mm.get(id)?.color.hex,
    };
  }, [data]);
}
