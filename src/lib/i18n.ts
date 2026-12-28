/**
 * Lightweight EN / ID localization dictionary for UI chrome.
 */

export type Locale = 'en' | 'id';

const STORAGE_KEY = 'portfolio-locale';

const DICT: Record<Locale, Record<string, string>> = {
  en: {
    'hero.available': 'Available for Projects',
    'hero.hi': "Hi, I'm",
    'hero.location': 'Location',
    'hero.education': 'Education',
    'hero.downloadCv': 'Download CV',
    'hero.resume': 'Print Resume',
    'hero.contactMe': 'Contact Me',
    'section.about': 'About Me',
    'section.biography': 'Biography',
    'section.experience': 'Work Experience',
    'section.education': 'Education Timeline',
    'section.skills': 'Skills Dashboard',
    'section.projects': 'Projects Portfolio',
    'section.contact': 'Get In Touch',
    'contact.available': 'Available for freelance projects & full-time roles',
    'contact.name': 'Your Name',
    'contact.message': 'Message',
    'contact.sendWa': 'Send via WhatsApp',
    'contact.sendEmail': 'Send via Email',
    'contact.orDirect': 'Or reach me directly',
    'filter.all': 'All',
    'filter.completed': 'Completed',
    'filter.wip': 'In Progress',
    'filter.placeholder': 'Filter by title or tech...',
    'menu.title': 'Quick Settings',
    'menu.theme': 'Switch Theme',
    'menu.preset': 'Color Preset',
    'menu.lang': 'Language',
    'menu.hero3d': '3D Hero Animation',
    'menu.refresh': 'Refresh GitHub CMS',
    'menu.panel': 'Toggle Bottom Panel',
    'menu.search': 'Command Search',
    'modal.aboutProject': 'About Project',
    'modal.techUsed': 'Technologies Used',
    'modal.sourceCode': 'Source Code',
    'modal.liveDemo': 'Live Demo',
    'empty.title': 'No Editors Open',
    'empty.subtitle': 'Pick a file from the Explorer or use a shortcut below.',
  },
  id: {
    'hero.available': 'Tersedia untuk Proyek',
    'hero.hi': 'Halo, saya',
    'hero.location': 'Lokasi',
    'hero.education': 'Pendidikan',
    'hero.downloadCv': 'Unduh CV',
    'hero.resume': 'Cetak Resume',
    'hero.contactMe': 'Hubungi Saya',
    'section.about': 'Tentang Saya',
    'section.biography': 'Biografi',
    'section.experience': 'Pengalaman Kerja',
    'section.education': 'Riwayat Pendidikan',
    'section.skills': 'Daftar Keahlian',
    'section.projects': 'Portofolio Proyek',
    'section.contact': 'Hubungi Saya',
    'contact.available': 'Tersedia untuk proyek freelance & posisi full-time',
    'contact.name': 'Nama Anda',
    'contact.message': 'Pesan',
    'contact.sendWa': 'Kirim via WhatsApp',
    'contact.sendEmail': 'Kirim via Email',
    'contact.orDirect': 'Atau hubungi langsung',
    'filter.all': 'Semua',
    'filter.completed': 'Selesai',
    'filter.wip': 'Berjalan',
    'filter.placeholder': 'Filter judul atau teknologi...',
    'menu.title': 'Pengaturan Cepat',
    'menu.theme': 'Ganti Tema',
    'menu.preset': 'Preset Warna',
    'menu.lang': 'Bahasa',
    'menu.hero3d': 'Animasi Hero 3D',
    'menu.refresh': 'Muat Ulang CMS GitHub',
    'menu.panel': 'Buka/Tutup Panel Bawah',
    'menu.search': 'Pencarian & Perintah',
    'modal.aboutProject': 'Tentang Proyek',
    'modal.techUsed': 'Teknologi Digunakan',
    'modal.sourceCode': 'Kode Sumber',
    'modal.liveDemo': 'Demo Langsung',
    'empty.title': 'Tidak Ada Editor Terbuka',
    'empty.subtitle': 'Pilih file di Explorer atau gunakan shortcut di bawah.',
  },
};

export function getSavedLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'id' ? 'id' : 'en';
  } catch {
    return 'en';
  }
}

export function t(locale: Locale, key: string): string {
  return DICT[locale]?.[key] ?? DICT.en[key] ?? key;
}

export function applyLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors
  }

  document.documentElement.setAttribute('lang', locale);

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(locale, key);
  });

  document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key) el.placeholder = t(locale, key);
  });

  const label = document.getElementById('menu-lang-label');
  if (label) label.textContent = locale.toUpperCase();

  const statusLang = document.getElementById('status-locale');
  if (statusLang) statusLang.textContent = locale.toUpperCase();
}
