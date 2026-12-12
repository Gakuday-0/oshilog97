import { ChipGroup, Field, Screen, Section } from '../../components';
import { useSettings } from '../../app/SettingsProvider';
import { useQuery } from '../../data/RepositoryProvider';
import { ACCENTS, BASES, THEME_PRESETS, accentFromColorName, findAccent, type AccentId, type BaseMode, type ThemeSetting } from '../../design/themes';
import { useDirectoryIndex } from '../../hooks/useDirectoryIndex';
import { accentLabel } from './shared';
import s from './theme.module.css';

export function ThemeScreen() {
  const { settings, update } = useSettings();
  const dir = useDirectoryIndex();
  const { data: oshi } = useQuery((r) => r.oshi.list(), [], ['oshi']);
  const main = (oshi ?? []).find((o) => o.level === 'main' && o.targetType === 'member');
  const mainMember = dir.member(main?.targetId);

  const base = (settings.theme.base ?? 'light') as BaseMode;
  const accent = (settings.theme.accent ?? 'mono') as AccentId;
  const setTheme = (t: ThemeSetting) => update({ theme: { base: t.base, accent: t.accent } });

  /** その組み合わせで実際に使う塗りの色 */
  const fillOf = (id: AccentId, b: BaseMode) => findAccent(id === 'oshi' ? accentFromColorName(mainMember?.color.name) : id).fill[b];

  const accentOptions: { id: AccentId; label: string }[] = [...ACCENTS.map((a) => ({ id: a.id as AccentId, label: a.label })), { id: 'oshi', label: '推しカラー' }];

  return (
    <Screen title="テーマ" back>
      <div className={s.previewWrap}>
        <Preview />
      </div>

      <Section title="見出しの書体"><ChipGroup label="紙面" value={settings.editorial?'serif':'sans'} options={[{label:'ゴシック',value:'sans'},{label:'明朝・余白広め',value:'serif'}]} onChange={v=>update({editorial:v==='serif'})}/></Section>
      <Section title="おすすめ">
        <div className={s.presets} role="radiogroup" aria-label="おすすめのテーマ">
          {THEME_PRESETS.map((p) => {
            const on = p.setting.base === base && p.setting.accent === accent;
            const b = BASES[p.setting.base];
            return (
              <button key={p.id} type="button" role="radio" aria-checked={on} className={s.preset} onClick={() => setTheme(p.setting)}>
                <span className={s.presetSample} style={{ background: b.bg, color: b.text, borderColor: b.line }} aria-hidden>
                  <span className={s.sampleRule} style={{ background: b.rule }} />
                  <span className={s.sampleLine} style={{ background: b.text }} />
                  <span className={s.sampleLine} data-short="" style={{ background: b.text3 }} />
                  <span className={s.sampleAccent} style={{ background: fillOf(p.setting.accent, p.setting.base) }} />
                </span>
                <span className={s.presetLabel}>{p.label}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="地の色">
        <ChipGroup<BaseMode>
          label="地の色"
          wrap
          value={base}
          options={[
            { value: 'light', label: '明るい（白）' },
            { value: 'dark', label: '暗い（黒）' },
          ]}
          onChange={(v) => setTheme({ base: v, accent })}
        />
      </Section>

      <Section title="アクセントの色" note="選択中のタブ、推し登録、大事な数字など、決まった場所だけに使います。">
        <div className={s.accents} role="radiogroup" aria-label="アクセントの色">
          {accentOptions.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} className={s.accent} onClick={() => setTheme({ base, accent: a.id })}>
              <span className={s.accentSwatch} style={{ background: fillOf(a.id, base) }} aria-hidden />
              <span className={s.accentLabel}>{a.label}</span>
            </button>
          ))}
        </div>
        <p className={s.note}>
          {mainMember
            ? `「推しカラー」は最推しのメンバー（${mainMember.name}・${mainMember.color.name}）のメンバーカラーに合わせます。`
            : '「推しカラー」は最推しのメンバーのメンバーカラーに合わせます。最推しのメンバーがいないときは標準の色になります。'}
          {accent === 'oshi' && mainMember && ` いまは「${accentLabel(accentFromColorName(mainMember.color.name))}」です。`}
        </p>
      </Section>

      <Section title="文字の大きさ">
        <Field label="本文の大きさ" hint="「大きめ」は全体の文字を約1.1倍にします。">
          <ChipGroup<'standard' | 'large'>
            label="文字の大きさ"
            wrap
            value={settings.textSize}
            options={[
              { value: 'standard', label: '標準' },
              { value: 'large', label: '大きめ' },
            ]}
            onChange={(v) => update({ textSize: v })}
          />
        </Field>
      </Section>
    </Screen>
  );
}

/** いまのテーマで、主な部品がどう見えるか */
function Preview() {
  return (
    <figure className={s.preview} aria-label="見本">
      <figcaption className={s.previewCap}>見本</figcaption>
      <div className={s.pvRule} />
      <p className={s.pvHead}>
        ニュース<span>NEWS</span>
      </p>
      <div className={s.pvRow}>
        <span className={s.pvMono} aria-hidden>
          そ
        </span>
        <span className={s.pvText}>
          <span className={s.pvOver}>あおぞらメトロノーム</span>
          <span className={s.pvTitle}>天野 そら</span>
        </span>
        <span className={s.pvNum}>
          <span className="num">12</span>回
        </span>
      </div>
      <div className={s.pvActions}>
        <span className={s.pvBtn}>★ 最推しに登録済み</span>
        <span className={s.pvChip}>愛知</span>
      </div>
      <div className={s.pvTabs} aria-hidden>
        <span data-on="">ホーム</span>
        <span>名鑑</span>
        <span>チェキ</span>
      </div>
    </figure>
  );
}
