/**
 * i18n.js — Japanese / English translations
 */

export const TRANSLATIONS = {
  ja: {
    appTitle:       'ライフワーククロック',
    appSubtitle:    '24 時間の使い方を可視化',
    modeWeekday:    '平日',
    modeWeekend:    '週末',
    preset:         'プリセット',
    presetOffice:   '会社員（通勤）',
    presetRemote:   'リモートワーカー',
    presetStudent:  '学生',
    presetCustom:   'カスタム',
    addBlock:       'ブロック追加',
    editBlock:      'ブロック編集',
    deleteBlock:    '削除',
    save:           '保存',
    cancel:         'キャンセル',
    category:       'カテゴリ',
    label:          'ラベル',
    startHour:      '開始時刻',
    endHour:        '終了時刻',
    stats:          '統計',
    totalHours:     '合計時間',
    hours:          '時間',
    exportPng:      'PNG 保存',
    exportJson:     'JSON 書き出し',
    importJson:     'JSON 読み込み',
    themeLight:     'ライト',
    themeDark:      'ダーク',
    validOk:        '24 時間ぴったり',
    validGap:       '未割り当て時間あり',
    validOverlap:   '重複あり',
    validTotal:     '合計: {h} 時間',
    confirmDelete:  'このブロックを削除しますか？',
    labelPlaceholder: 'メモ（任意）',
    crossesMidnight: '深夜をまたぐ',
  },
  en: {
    appTitle:       'Lifework Clock',
    appSubtitle:    'Visualize your 24-hour day',
    modeWeekday:    'Weekday',
    modeWeekend:    'Weekend',
    preset:         'Preset',
    presetOffice:   '9-to-5 Office Worker',
    presetRemote:   'Remote Dev',
    presetStudent:  'Student',
    presetCustom:   'Custom',
    addBlock:       'Add Block',
    editBlock:      'Edit Block',
    deleteBlock:    'Delete',
    save:           'Save',
    cancel:         'Cancel',
    category:       'Category',
    label:          'Label',
    startHour:      'Start Hour',
    endHour:        'End Hour',
    stats:          'Stats',
    totalHours:     'Total Hours',
    hours:          'h',
    exportPng:      'Save PNG',
    exportJson:     'Export JSON',
    importJson:     'Import JSON',
    themeLight:     'Light',
    themeDark:      'Dark',
    validOk:        '24 hours complete',
    validGap:       'Time gaps exist',
    validOverlap:   'Overlapping blocks',
    validTotal:     'Total: {h}h',
    confirmDelete:  'Delete this block?',
    labelPlaceholder: 'Note (optional)',
    crossesMidnight: 'Crosses midnight',
  },
};

/** Current locale — 'ja' or 'en' */
let _locale = navigator?.language?.startsWith('ja') ? 'ja' : 'en';

export function getLocale() { return _locale; }

export function setLocale(locale) {
  if (!TRANSLATIONS[locale]) throw new Error(`Unknown locale: ${locale}`);
  _locale = locale;
}

/** Translate a key, optionally interpolating {h} etc. */
export function t(key, vars = {}) {
  const dict = TRANSLATIONS[_locale] || TRANSLATIONS.en;
  let str = dict[key] ?? TRANSLATIONS.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replace(`{${k}}`, v);
  }
  return str;
}
