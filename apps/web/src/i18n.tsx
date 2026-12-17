import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

// [English, Urdu]
const words = {
  appName: ['Gandum Khata', 'گندم کھاتہ'],
  dashboard: ['Today', 'آج'],
  customers: ['Customers', 'گاہک'],
  pisai: ['Walk-in grinding', 'نقد پسائی'],
  rates: ['Rates', 'ریٹ'],
  lock: ['Lock', 'لاک'],
  logout: ['Log out', 'لاگ آؤٹ'],
  language: ['اردو', 'English'],

  setupTitle: ['Create the owner account', 'مالک کا اکاؤنٹ بنائیں'],
  loginTitle: ['Log in', 'لاگ ان'],
  lockedTitle: ['Screen locked', 'اسکرین لاک ہے'],
  username: ['Username', 'یوزر نیم'],
  password: ['Password (8 or more letters)', 'پاس ورڈ (کم از کم ۸ حروف)'],
  pin: ['PIN (4 to 6 digits)', 'پن (۴ سے ۶ ہندسے)'],
  unlock: ['Unlock', 'کھولیں'],
  setupKey: ['Setup key', 'سیٹ اپ کی'],
  e_BAD_SETUP_KEY: ['Wrong setup key', 'سیٹ اپ کی غلط ہے'],
  create: ['Create account', 'اکاؤنٹ بنائیں'],

  depositsToday: ['Wheat deposited', 'آج جمع گندم'],
  attaToday: ['Atta issued', 'آج دیا گیا آٹا'],
  pisaiToday: ['Walk-in grinding', 'آج نقد پسائی'],
  cashToday: ['Cash received', 'آج نقد وصولی'],
  heldTotal: ['Wheat held for customers', 'گاہکوں کی کل گندم'],
  kachraToday: ['Kachra removed', 'آج کا کچرا'],

  search: ['Search by name or phone', 'نام یا فون سے تلاش کریں'],
  newCustomer: ['New customer', 'نیا گاہک'],
  name: ['Name', 'نام'],
  phone: ['Phone', 'فون'],
  address: ['Address', 'پتہ'],
  notes: ['Notes', 'نوٹ'],
  save: ['Save', 'محفوظ کریں'],
  cancel: ['Cancel', 'منسوخ'],
  noCustomers: ['No customers found', 'کوئی گاہک نہیں ملا'],
  showArchived: ['Show archived', 'آرکائیو دکھائیں'],
  archive: ['Archive', 'آرکائیو'],
  unarchive: ['Restore', 'بحال کریں'],
  remove: ['Delete', 'حذف کریں'],
  edit: ['Edit', 'تبدیل کریں'],
  confirmRemove: ['Delete this customer?', 'کیا یہ گاہک حذف کریں؟'],

  wallet: ['Wheat in wallet', 'جمع گندم'],
  man: ['man', 'من'],
  newDeposit: ['Deposit wheat', 'گندم جمع'],
  issueAtta: ['Give atta', 'آٹا دیں'],
  returnWheat: ['Return wheat', 'گندم واپسی'],
  history: ['History', 'کھاتہ'],
  date: ['Date', 'تاریخ'],
  receipt: ['Receipt', 'رسید'],
  type: ['Type', 'قسم'],
  change: ['Change (kg)', 'کمی بیشی (کلو)'],
  balance: ['Balance (kg)', 'بقایا (کلو)'],
  noHistory: ['No entries yet', 'ابھی کوئی اندراج نہیں'],
  t_deposit: ['Deposit', 'جمع'],
  t_safai_fee_wallet: ['Safai fee', 'صفائی مزدوری'],
  t_issue: ['Atta', 'آٹا'],
  t_withdrawal: ['Returned', 'واپسی'],
  t_void: ['Cancelled', 'منسوخ شدہ'],
  voidEntry: ['Cancel entry', 'اندراج منسوخ'],
  correct: ['Correct', 'درست کریں'],
  voidAsk: ['Why is this entry being cancelled? (can be left empty)', 'یہ اندراج کیوں منسوخ کر رہے ہیں؟ (خالی چھوڑ سکتے ہیں)'],
  reason: ['Reason for the correction', 'درستگی کی وجہ'],
  correcting: ['Correcting', 'درستگی'],
  oldRates: ['The rates of the original entry are used.', 'پرانے اندراج والا ریٹ لگے گا۔'],

  grossKg: ['Weight (kg)', 'وزن (کلو)'],
  grade: ['Wheat condition', 'گندم کی حالت'],
  saaf: ['Clean', 'صاف'],
  ghair_saaf: ['Unclean', 'غیر صاف'],
  kachraKg: ['Kachra (kg)', 'کچرا (کلو)'],
  netKg: ['Net weight', 'خالص وزن'],
  safaiFee: ['Safai fee', 'صفائی مزدوری'],
  feeMode: ['Safai fee paid by', 'صفائی مزدوری کی ادائیگی'],
  cash: ['Cash', 'نقد'],
  fromWallet: ['From wheat', 'گندم سے'],
  attaKg: ['Atta (kg)', 'آٹا (کلو)'],
  returnKg: ['Wheat to return (kg)', 'واپس دی جانے والی گندم (کلو)'],
  attaRate: ['Atta rate', 'آٹے کا ریٹ'],
  wheatRate: ['Wheat rate', 'گندم کا ریٹ'],
  bill: ['Bill', 'بل'],
  wheatUsed: ['Wheat used', 'استعمال گندم'],
  walletAfter: ['Wallet after', 'بقایا گندم'],
  cashDue: ['Cash to collect', 'نقد وصول کریں'],
  customerName: ['Name (optional)', 'نام (اختیاری)'],
  attaOut: ['Atta weight after grinding (optional)', 'پسائی کے بعد آٹے کا وزن (اختیاری)'],
  rate: ['Rate', 'ریٹ'],
  fee: ['Grinding fee', 'پسائی مزدوری'],
  wastage: ['High kachra, please check', 'کچرا زیادہ ہے، چیک کریں'],

  review: ['Check (Enter)', 'چیک کریں (Enter)'],
  confirm: ['Confirm and save (Enter)', 'پکا کریں (Enter)'],
  back: ['Go back', 'واپس'],
  saved: ['Saved', 'محفوظ ہو گیا'],
  newEntry: ['New entry', 'نیا اندراج'],
  done: ['Done', 'ٹھیک ہے'],
  todaysJobs: ["Today's grinding", 'آج کی پسائی'],

  wheat: ['Wheat', 'گندم'],
  atta: ['Atta', 'آٹا'],
  safai_fee: ['Safai fee', 'صفائی مزدوری'],
  pisai_saaf: ['Grinding, clean wheat', 'پسائی، صاف گندم'],
  pisai_ghair_saaf: ['Grinding, unclean wheat', 'پسائی، غیر صاف گندم'],
  perKg: ['Rs per kg', 'روپے فی کلو'],
  todayRates: ["Today's rates", 'آج کے ریٹ'],
  setRates: ['Set new rates (leave empty to keep)', 'نئے ریٹ (جو نہ بدلنا ہو خالی چھوڑیں)'],
  notSet: ['Not set', 'مقرر نہیں'],
  ratesMissing: ['Some rates are not set. Set them before making entries.', 'کچھ ریٹ مقرر نہیں۔ اندراج سے پہلے ریٹ لگائیں۔'],
  rateHistory: ['Rate history', 'ریٹ کی تاریخ'],

  required: ['Required', 'ضروری ہے'],
  badWeight: ['Enter a weight above zero, at most 3 decimals', 'صفر سے زیادہ وزن لکھیں'],
  badKachra: ['Kachra must be less than the weight', 'کچرا وزن سے کم ہونا چاہیے'],
  badRate: ['Enter a rate, at most 2 decimals', 'درست ریٹ لکھیں'],
  badPin: ['4 to 6 digits', '۴ سے ۶ ہندسے'],
  short: ['Too short', 'بہت چھوٹا ہے'],
  loading: ['Loading…', 'انتظار کریں…'],
  print: ['Print receipt', 'رسید پرنٹ'],
  printShort: ['Print', 'پرنٹ'],
  cashRegister: ['Cash', 'نقدی'],
  cashTotal: ['Total cash', 'کل نقدی'],
  noCash: ['No cash entries', 'کوئی نقد اندراج نہیں'],
  c_safai_fee: ['Safai fee', 'صفائی مزدوری'],
  c_issue_cash: ['Atta', 'آٹا'],
  c_pisai: ['Grinding', 'پسائی'],
  c_void: ['Returned (cancelled)', 'واپس (منسوخ)'],
  settings: ['Settings', 'سیٹنگز'],
  shop: ['Shop and receipts', 'دکان اور رسید'],
  shopName: ['Shop name', 'دکان کا نام'],
  footerEn: ['Receipt footer (English)', 'رسید کے نیچے (انگریزی)'],
  footerUr: ['Receipt footer (Urdu)', 'رسید کے نیچے (اردو)'],
  wastagePct: ['Warn when kachra is above (%)', 'کچرا اس فیصد سے زیادہ ہو تو خبردار کریں'],
  idleMinutes: ['Lock after idle minutes', 'کتنے منٹ بعد لاک ہو'],
  paper: ['Receipt paper', 'رسید کا کاغذ'],
  feeBasis: ['Grinding fee is charged on', 'پسائی مزدوری کس وزن پر'],
  grossWeight: ['Gross weight', 'کل وزن'],
  showMan: ['Also show man', 'من بھی دکھائیں'],
  yes: ['Yes', 'ہاں'],
  no: ['No', 'نہیں'],
  changeSecrets: ['Change password or PIN', 'پاس ورڈ یا پن بدلیں'],
  currentPassword: ['Current password', 'موجودہ پاس ورڈ'],
  newPassword: ['New password', 'نیا پاس ورڈ'],
  newPin: ['New PIN', 'نیا پن'],
  backup: ['Backup', 'بیک اپ'],
  lastBackup: ['Last backup', 'آخری بیک اپ'],
  backupNow: ['Back up now', 'ابھی بیک اپ لیں'],
  backupOld: ['No backup in the last day. Open Settings.', 'ایک دن سے بیک اپ نہیں ہوا۔ سیٹنگز کھولیں۔'],
  walletBad: ['A wallet does not match its history:', 'کھاتہ اور اندراج میں فرق ہے:'],
  e_BACKUP_FAILED: ['Backup failed', 'بیک اپ نہیں ہو سکا'],

  e_OFFLINE: ['Server not reachable', 'سرور سے رابطہ نہیں'],
  e_BAD_CREDENTIALS: ['Wrong username or password', 'یوزر نیم یا پاس ورڈ غلط ہے'],
  e_TOO_MANY_ATTEMPTS: ['Too many wrong passwords, wait 5 minutes', 'بہت غلط کوششیں، ۵ منٹ انتظار کریں'],
  e_BAD_PIN: ['Wrong PIN', 'غلط پن'],
  e_NOT_LOGGED_IN: ['Please log in again', 'دوبارہ لاگ ان کریں'],
  e_RATE_MISSING: ["Set today's rates first", 'پہلے آج کے ریٹ لگائیں'],
  e_INSUFFICIENT_WALLET: ['Not enough wheat in the wallet', 'کھاتے میں اتنی گندم نہیں'],
  e_CUSTOMER_HAS_ENTRIES: ['This customer has entries; archive instead', 'اس گاہک کے اندراج ہیں، آرکائیو کریں'],
  e_CUSTOMER_ARCHIVED: ['Restore this customer first', 'پہلے گاہک کو بحال کریں'],
  e_ALREADY_VOID: ['This entry is already cancelled', 'یہ اندراج پہلے ہی منسوخ ہے'],
  e_REASON_REQUIRED: ['That day is closed; write a reason', 'وہ دن بند ہو چکا ہے، وجہ لکھیں'],
  e_SERVER_ERROR: ['Something went wrong', 'کوئی خرابی ہوئی'],
} as const satisfies Record<string, readonly [string, string]>;

export type Word = keyof typeof words;
export type Lang = 'en' | 'ur';

const Context = createContext<{ lang: Lang; t: (w: Word) => string; toggle: () => void } | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('lang') === 'ur' ? 'ur' : 'en'));

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    localStorage.setItem('lang', lang);
  }, [lang]);

  const t = (word: Word) => words[word][lang === 'ur' ? 1 : 0];
  return (
    <Context value={{ lang, t, toggle: () => setLang((l) => (l === 'ur' ? 'en' : 'ur')) }}>{children}</Context>
  );
}

export function useI18n() {
  const value = useContext(Context);
  if (!value) throw new Error('LanguageProvider missing');
  return value;
}

export const isWord = (key: string): key is Word => key in words;
