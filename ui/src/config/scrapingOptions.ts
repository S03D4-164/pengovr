/**
 * Scraping Options Configuration
 * 新しいオプションを追加する場合は、このファイルにのみ追加してください
 */

export interface OptionDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'checkbox' | 'select' | 'textarea' | 'divider';
  default: any;
  placeholder?: string;
  options?: Array<{ value: any; label: string }>;
  min?: number;
  max?: number;
  step?: number;
}

export const SCRAPING_OPTIONS: OptionDefinition[] = [
  // User Agent
  {
    key: 'userAgent',
    label: 'UA',
    type: 'select',
    default: undefined,
    options: [], // Populated at runtime from API
  },
  // Language
  {
    key: 'language',
    label: 'Lang',
    type: 'select',
    default: 'ja',
    options: [
      { value: 'ja', label: 'ja' },
      { value: 'en', label: 'en' },
      { value: 'zh', label: 'zh' },
    ],
  },
  // Referrer
  {
    key: 'referrer',
    label: 'Referrer',
    type: 'text',
    default: undefined,
    placeholder: 'https://...',
  },
  // Proxy
  {
    key: 'proxy',
    label: 'Proxy',
    type: 'text',
    default: undefined,
    placeholder: 'ip:port',
  },
  // Timeout
  {
    key: 'timeout',
    label: 'Timeout (s)',
    type: 'number',
    default: 60,
    min: 30,
    max: 300,
    step: 30,
  },
  // Delay
  {
    key: 'delay',
    label: 'Delay (s)',
    type: 'number',
    default: 10,
    min: 0,
    max: 60,
    step: 5,
  },
  // Max Requests and Responses
  {
    key: 'maxNetworkCaptures',
    label: 'Max Req/Res',
    type: 'number',
    default: 100,
    min: 100,
    max: 1000,
    step: 100,
  },
  {
    key: 'divider-textarea',
    label: '',
    type: 'divider',
    default: null,
  },
  // Actions
  {
    key: 'actions',
    label: 'Actions',
    type: 'textarea',
    default: undefined,
    placeholder: 'click>#id',
  },
  // Extra Headers
  {
    key: 'extraHeaders',
    label: 'Ex Headers',
    type: 'textarea',
    default: undefined,
    placeholder: 'Header: Value',
  },
  {
    key: 'divider-checkbox',
    label: '',
    type: 'divider',
    default: null,
  },
  // Disable Script
  {
    key: 'disableScript',
    label: 'Disable Script',
    type: 'checkbox',
    default: false,
  },
  // Save HAR File
  {
    key: 'recordHar',
    label: 'Save harfile',
    type: 'checkbox',
    default: false,
  },
  // Xvfb Screenshot
  {
    key: 'scrot',
    label: 'Xvfb Screenshot',
    type: 'checkbox',
    default: false,
  },
  // Disable Enrichment
  {
    key: 'noenrich',
    label: 'Disable Enrichment',
    type: 'checkbox',
    default: false,
  },
  // Disable Enrichment
  {
    key: 'pageonly',
    label: 'Save Webpage Only',
    type: 'checkbox',
    default: false,
  },
  {
    key: 'keeps3',
    label: 'Keep S3 files',
    type: 'checkbox',
    default: false,
  },
  // Save Media Files
  {
    key: 'saveMedia',
    label: 'Save Media Files',
    type: 'checkbox',
    default: false,
  },
];

/**
 * デフォルトのスクレイピングオプションオブジェクトを生成
 * 新しいオプションを追加した場合、このファイルのみ編集すればOK
 * @param userAgentOverride - userAgent の初期値を上書き（オプション）
 * @returns デフォルト値を持つスクレイピングオプションオブジェクト
 */
export function getDefaultScrapingOptions(userAgentOverride?: string): Record<string, any> {
  const defaults: Record<string, any> = {};
  
  for (const option of SCRAPING_OPTIONS) {
    // divider は除外
    if (option.type === 'divider') {
      continue;
    }
    
    // userAgent は override があれば使用、なければ default
    if (option.key === 'userAgent') {
      defaults[option.key] = userAgentOverride || option.default || '';
    } else {
      defaults[option.key] = option.default !== undefined ? option.default : '';
    }
  }
  
  return defaults;
}
