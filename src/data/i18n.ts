import type { AppLanguage, MobileDockItemId } from '../types/media';

export interface UIStrings {
  brandName: string;
  nav: {
    home: string;
    series: string;
    movies: string;
    anime: string;
    watchlist: string;
    downloads: string;
    settings: string;
    search: string;
  };
  hero: {
    featured: string;
    watchNow: string;
    details: string;
    download: string;
    addWatchlist: string;
    removeWatchlist: string;
    prevSlide: string;
    nextSlide: string;
  };
  home: {
    continueWatching: string;
    trendingNow: string;
    trendingSubtitle: string;
    topTen: string;
    topTenSubtitle: string;
    latestSeries: string;
    latestSeriesSubtitle: string;
    latestMovies: string;
    latestMoviesSubtitle: string;
    animeSpotlight: string;
    animeSubtitle: string;
    arabicWorks: string;
    arabicWorksSub: string;
    asianDramas: string;
    asianDramasSub: string;
    winterShelf: string;
    winterShelfSub: string;
    portalAll: string;
    portalWinter: string;
    portalArabic: string;
    portalAsian: string;
    portalGlobal: string;
    portalMovies: string;
    portalAnime: string;
    browseGenres: string;
    topRatedSeries: string;
    acclaimedMovies: string;
    viewAll: string;
    loadErrorTitle: string;
    loadErrorDesc: string;
    retry: string;
  };
  browse: {
    seriesTitle: string;
    seriesSubtitle: string;
    moviesTitle: string;
    moviesSubtitle: string;
    animeTitle: string;
    animeSubtitle: string;
    airingToday: string;
    airingTodaySub: string;
    sortPopular: string;
    sortRating: string;
    sortNewest: string;
    all: string;
    availableWorks: string;
    noMatches: string;
    noMatchesSub: string;
    showAll: string;
    loadMore: string;
    loadingMore: string;
  };
  detail: {
    back: string;
    close: string;
    watchNow: string;
    resumeMovie: string;
    download: string;
    downloadSeason: string;
    trailer: string;
    inWatchlist: string;
    addToWatchlist: string;
    share: string;
    copyLink: string;
    linkCopied: string;
    episodes: string;
    readMore: string;
    showLess: string;
    cast: string;
    characters: string;
    aboutWork: string;
    genre: string;
    releaseYear: string;
    duration: string;
    avgEpisode: string;
    originalLang: string;
    director: string;
    production: string;
    relatedWorks: string;
    relatedSubtitle: string;
    episodeWord: string;
    startFirstEpisode: string;
    playFirstEpisode: string;
  };
  download: {
    title: string;
    subtitleMovie: string;
    subtitleSeries: string;
    modeEpisode: string;
    modeSeason: string;
    chooseQuality: string;
    chooseSeason: string;
    selectedCount: string;
    startDownload: string;
    startBatch: string;
    startedNotice: string;
    batchStartedNotice: string;
    unavailable: string;
    emptyTitle: string;
    emptyDesc: string;
    pageTitle: string;
    pageSubtitle: string;
    clearAll: string;
    watchOffline: string;
    offlineBadge: string;
    pause: string;
    resume: string;
    retry: string;
    remove: string;
    queued: string;
    resolving: string;
    downloading: string;
    paused: string;
    failed: string;
    storageUsed: string;
    alreadySaved: string;
    backToLibrary: string;
    seriesEpisodesCount: string;
    seasonCount: string;
    deleteSeries: string;
    quotaError: string;
    readyCount: string;
    downloadingCount: string;
  };
  player: {
    back: string;
    prevEp: string;
    nextEp: string;
    episodes: string;
    download: string;
    restart: string;
    switchServer: string;
    serversTitle: string;
    preparing: string;
    unavailableTitle: string;
    unavailableDesc: string;
    backToBrowse: string;
    nowPlaying: string;
    offlineMode: string;
    subtitlesOff: string;
    speed: string;
  };
  settings: {
    title: string;
    subtitle: string;
    tabGeneral: string;
    tabPlayer: string;
    tabDownloads: string;
    tabAppearance: string;
    tabData: string;
    languageSection: string;
    languageDesc: string;
    arabicLabel: string;
    englishLabel: string;
    sourcesSection: string;
    sourcesDesc: string;
    defaultServer: string;
    defaultQuality: string;
    defaultSubtitles: string;
    subtitlesAr: string;
    subtitlesEn: string;
    subtitlesOff: string;
    sourcePriority: string;
    priorityBalanced: string;
    priorityArabic: string;
    priorityGlobal: string;
    wifiOnlyDownloads: string;
    wifiOnlyDesc: string;
    storageSection: string;
    storagePersisted: string;
    storageTransient: string;
    autoPlayNext: string;
    autoPlayNextDesc: string;
    saveProgress: string;
    saveProgressDesc: string;
    mobileBarSection: string;
    mobileBarDesc: string;
    enableMobileBar: string;
    barStyle: string;
    barStyleLabeled: string;
    barStyleCompact: string;
    customizeButtons: string;
    buttonsHint: string;
    livePreview: string;
    displaySection: string;
    gridDensity: string;
    densityComfortable: string;
    densityCompact: string;
    showRatings: string;
    pwaSection: string;
    pwaInstalled: string;
    pwaReady: string;
    pwaInstallBtn: string;
    pwaIOSHint: string;
    dataSection: string;
    clearHistory: string;
    clearDownloads: string;
    resetSettings: string;
    exportBackup: string;
    importBackup: string;
    importSuccess: string;
    importFailed: string;
    savedToast: string;
  };
  pwa: {
    bannerTitle: string;
    bannerDescAndroid: string;
    bannerDescIOS: string;
    installNow: string;
    howToInstall: string;
    later: string;
    iosGuideTitle: string;
    iosStep1: string;
    iosStep2: string;
    offlineBanner: string;
  };
  watchlist: {
    title: string;
    subtitle: string;
    all: string;
    series: string;
    movies: string;
    anime: string;
    continueTitle: string;
    continueSub: string;
    clearHistory: string;
    savedTitle: string;
    emptyTitle: string;
    emptyDesc: string;
    explore: string;
    noCategoryMatches: string;
    showAllSaved: string;
  };
  search: {
    placeholder: string;
    cancel: string;
    recent: string;
    clear: string;
    popular: string;
    byGenre: string;
    searching: string;
    noResults: string;
    noResultsSub: string;
    all: string;
    movies: string;
    series: string;
    anime: string;
  };
  footer: {
    tagline: string;
  };
}

const AR: UIStrings = {
  brandName: 'سينما',
  nav: {
    home: 'الرئيسية',
    series: 'المسلسلات',
    movies: 'الأفلام',
    anime: 'الأنمي',
    watchlist: 'قائمتي',
    downloads: 'التحميلات',
    settings: 'الإعدادات',
    search: 'بحث',
  },
  hero: {
    featured: 'مميز',
    watchNow: 'شاهد الآن',
    details: 'التفاصيل',
    download: 'تحميل',
    addWatchlist: 'إضافة إلى قائمتي',
    removeWatchlist: 'إزالة من قائمتي',
    prevSlide: 'العرض السابق',
    nextSlide: 'العرض التالي',
  },
  home: {
    continueWatching: 'متابعة المشاهدة',
    trendingNow: 'الأكثر رواجاً الآن',
    trendingSubtitle: 'أحدث الإنتاجات العالمية التي يتصدرها الجمهور هذا الموسم',
    topTen: 'أفضل 10 أعمال',
    topTenSubtitle: 'الأعلى تقييماً وشعبية في 2025 – 2026',
    latestSeries: 'أحدث المسلسلات',
    latestSeriesSubtitle: 'إصدارات حديثة وحلقات متجددة يومياً',
    latestMovies: 'أحدث الأفلام',
    latestMoviesSubtitle: 'أبرز الأفلام السينمائية الحديثة',
    animeSpotlight: 'عالم الأنمي',
    animeSubtitle: 'أقوى مواسم الأنمي الحالية وترجمة عربية احترافية حديثة',
    arabicWorks: 'المسلسلات والأفلام العربية',
    arabicWorksSub: 'أحدث مسلسلات رمضان والدراما العربية ببوستراتها ومعلوماتها الكاملة',
    asianDramas: 'الدراما الآسيوية والكورية',
    asianDramasSub: 'أحدث المسلسلات الكورية واليابانية والصينية والتركية مترجمة للعربية',
    winterShelf: 'أجواء الشتاء والثلج',
    winterShelfSub: 'أفلام ومسلسلات شتوية دافئة ومثيرة لليالي البرد',
    portalAll: 'الكل',
    portalWinter: 'أجواء الشتاء',
    portalArabic: 'عربي ورمضان',
    portalAsian: 'آسيوي وكوري',
    portalGlobal: 'عالمي',
    portalMovies: 'أفلام',
    portalAnime: 'أنمي',
    browseGenres: 'تصفّح حسب التصنيف',
    topRatedSeries: 'مسلسلات بتقييمات استثنائية',
    acclaimedMovies: 'أفلام لا تُفوّت',
    viewAll: 'عرض الكل',
    loadErrorTitle: 'تعذر تحميل العروض الآن',
    loadErrorDesc: 'يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.',
    retry: 'إعادة المحاولة',
  },
  browse: {
    seriesTitle: 'المسلسلات',
    seriesSubtitle: 'أحدث المسلسلات العالمية 2025–2026 ومواسمها الكاملة للمشاهدة والتحميل.',
    moviesTitle: 'الأفلام',
    moviesSubtitle: 'أحدث الإصدارات السينمائية وأعظم الأفلام العالمية بدون إعلانات.',
    animeTitle: 'الأنمي',
    animeSubtitle: 'أحدث مسلسلات وأفلام الأنمي المستمرة والمكتملة بجودة فائقة.',
    airingToday: 'حلقات جديدة اليوم',
    airingTodaySub: 'مسلسلات تُبث حلقاتها الجديدة الآن',
    sortPopular: 'الأحدث والأشهر',
    sortRating: 'الأعلى تقييماً',
    sortNewest: 'سنة الإصدار',
    all: 'الكل',
    availableWorks: 'عمل متاح',
    noMatches: 'لا توجد أعمال مطابقة لهذا التصنيف',
    noMatchesSub: 'جرّب اختيار تصنيف آخر أو عرض جميع الأعمال.',
    showAll: 'عرض الكل',
    loadMore: 'عرض المزيد',
    loadingMore: 'جارٍ التحميل...',
  },
  detail: {
    back: 'رجوع',
    close: 'إغلاق',
    watchNow: 'شاهد الآن',
    resumeMovie: 'متابعة الفيلم',
    download: 'تحميل',
    downloadSeason: 'تحميل الموسم بالكامل',
    trailer: 'الإعلان',
    inWatchlist: 'في قائمتي',
    addToWatchlist: 'قائمتي',
    share: 'مشاركة',
    copyLink: 'نسخ الرابط',
    linkCopied: 'تم نسخ رابط العمل للمشاركة',
    episodes: 'الحلقات',
    readMore: 'قراءة المزيد',
    showLess: 'عرض أقل',
    cast: 'طاقم التمثيل',
    characters: 'الشخصيات الرئيسية',
    aboutWork: 'معلومات العمل',
    genre: 'التصنيف',
    releaseYear: 'سنة الإصدار',
    duration: 'مدة العرض',
    avgEpisode: 'متوسط الحلقة',
    originalLang: 'اللغة الأصلية',
    director: 'الإخراج',
    production: 'الإنتاج',
    relatedWorks: 'أعمال مشابهة',
    relatedSubtitle: 'قد تنال إعجابك أيضاً',
    episodeWord: 'الحلقة',
    startFirstEpisode: 'يمكنك البدء بمشاهدة الحلقة الأولى مباشرة.',
    playFirstEpisode: 'تشغيل الحلقة الأولى',
  },
  download: {
    title: 'تنزيل مباشر على جهازك',
    subtitleMovie: 'اختر الجودة ليبدأ حفظ الملف مباشرة في مجلد التنزيلات بمتصفحك وجهازك.',
    subtitleSeries: 'نزّل حلقة واحدة أو الموسم بالكامل كملفات مباشرة على جهازك.',
    modeEpisode: 'حلقة واحدة',
    modeSeason: 'الموسم بالكامل',
    chooseQuality: 'الجودة',
    chooseSeason: 'الموسم',
    selectedCount: 'حلقات',
    startDownload: 'تنزيل على الجهاز',
    startBatch: 'تنزيل الموسم على الجهاز',
    startedNotice: 'بدأ تنزيل الملف مباشرة إلى جهازك ومتصفحك',
    batchStartedNotice: 'بدأ تنزيل حلقات الموسم مباشرة إلى جهازك',
    unavailable: 'التنزيل غير متاح لهذا العمل حالياً.',
    emptyTitle: 'لا توجد تنزيلات محفوظة بعد',
    emptyDesc: 'الأفلام والحلقات التي تنزّلها ستُحفظ هنا لتشغيلها داخل الموقع في أي وقت بدون إنترنت.',
    pageTitle: 'التنزيلات بدون نت',
    pageSubtitle: 'شاهد أفلامك وحلقاتك المحفوظة مباشرة داخل المشغّل بدون إنترنت.',
    clearAll: 'حذف الكل',
    watchOffline: 'تشغيل بدون نت',
    offlineBadge: 'محفوظ بدون نت',
    pause: 'إيقاف مؤقت',
    resume: 'استكمال',
    retry: 'إعادة المحاولة',
    remove: 'حذف',
    queued: 'في الانتظار',
    resolving: 'جارٍ التجهيز...',
    downloading: 'جارٍ التنزيل',
    paused: 'متوقف مؤقتاً',
    failed: 'تعذر التنزيل',
    storageUsed: 'المساحة المستخدمة',
    alreadySaved: 'محفوظ ومجهّز للمشاهدة بدون نت',
    backToLibrary: 'العودة إلى مكتبة التنزيلات',
    seriesEpisodesCount: 'حلقة محفوظة',
    seasonCount: 'مواسم',
    deleteSeries: 'حذف المسلسل بالكامل',
    quotaError: 'المساحة المتاحة على الجهاز غير كافية، احذف بعض التنزيلات القديمة ثم أعد المحاولة.',
    readyCount: 'جاهز للمشاهدة',
    downloadingCount: 'قيد التحميل',
  },
  player: {
    back: 'رجوع',
    prevEp: 'السابقة',
    nextEp: 'الحلقة التالية',
    episodes: 'الحلقات',
    download: 'تنزيل',
    restart: 'إعادة التشغيل',
    switchServer: 'تبديل الخادم',
    serversTitle: 'اختر خادم البث',
    preparing: 'جارٍ تجهيز المشاهدة...',
    unavailableTitle: 'هذا العمل غير متاح للمشاهدة حالياً',
    unavailableDesc: 'نعمل على تحديث المكتبة باستمرار. يمكنك العودة واختيار عمل آخر.',
    backToBrowse: 'العودة للتصفح',
    nowPlaying: 'يُعرض الآن',
    offlineMode: 'تشغيل محلي بدون إنترنت',
    subtitlesOff: 'إيقاف الترجمة',
    speed: 'السرعة',
  },
  settings: {
    title: 'مركز الإعدادات والتخصيص',
    subtitle: 'لوحة تحكم متكاملة للغة، المصادر العربية والعالمية، التخزين بدون نت، وتخصيص شريط الهاتف.',
    tabGeneral: 'العامة واللغة',
    tabPlayer: 'المشغّل والمصادر',
    tabDownloads: 'التحميل والتخزين',
    tabAppearance: 'المظهر وشريط الهاتف',
    tabData: 'التطبيق والبيانات',
    languageSection: 'لغة الواجهة والاتجاه',
    languageDesc: 'تبديل لغة التطبيق بالكامل بين العربية (RTL) والإنجليزية (LTR).',
    arabicLabel: 'العربية',
    englishLabel: 'English',
    sourcesSection: 'خوادم البث والترجمة والمصادر',
    sourcesDesc: 'تفضيلات البث والترجمة التلقائية للأنمي والأفلام وأولوية المصادر.',
    defaultServer: 'خادم البث الافتراضي',
    defaultQuality: 'جودة التحميل المفضلة',
    defaultSubtitles: 'لغة الترجمة الافتراضية',
    subtitlesAr: 'العربية (تلقائي)',
    subtitlesEn: 'English',
    subtitlesOff: 'بدون ترجمة',
    sourcePriority: 'أولوية المصادر في التصفح',
    priorityBalanced: 'متوازن (عربي + عالمي)',
    priorityArabic: 'الأعمال العربية والآسيوية أولاً',
    priorityGlobal: 'الإنتاجات العالمية أولاً',
    wifiOnlyDownloads: 'التحميل عبر Wi-Fi فقط',
    wifiOnlyDesc: 'منع استهلاك بيانات الجوال عند تنزيل مواسم كاملة.',
    storageSection: 'مساحة التخزين للمشاهدة بدون نت',
    storagePersisted: 'التخزين الدائم مفعّل على جهازك لحماية التحميلات',
    storageTransient: 'تخزين مؤقت — يُنصح بتثبيت التطبيق للحفاظ على التحميلات',
    autoPlayNext: 'الانتقال التلقائي للحلقة التالية',
    autoPlayNextDesc: 'تفعيل زر وإمكانية التبديل السريع بين الحلقات.',
    saveProgress: 'حفظ سجل المشاهدة محلياً',
    saveProgressDesc: 'الاحتفاظ بنقطة التوقف والحلقات المشاهدة على جهازك.',
    mobileBarSection: 'تخصيص الشريط السفلي للهاتف',
    mobileBarDesc: 'اختر من 2 إلى 5 أزرار تظهر أسفل الشاشة على الجوال ورتّبها كما تفضّل.',
    enableMobileBar: 'تفعيل الشريط السفلي على الهاتف',
    barStyle: 'نمط عرض الأزرار',
    barStyleLabeled: 'أيقونات مع أسماء',
    barStyleCompact: 'أيقونات فقط (ناعم)',
    customizeButtons: 'الأزرار المعروضة والترتيب',
    buttonsHint: 'يمكنك تفعيل ما بين 2 و 5 أزرار وتغيير ترتيبها بالأسهم.',
    livePreview: 'معاينة فورية للشريط السفلي',
    displaySection: 'مظهر الشبكة والبطاقات',
    gridDensity: 'كثافة العرض في صفحات التصفح',
    densityComfortable: 'مريح (قياسي)',
    densityCompact: 'مكثّف (أعمدة أكثر)',
    showRatings: 'إظهار التقييمات على البطاقات',
    pwaSection: 'تثبيت التطبيق (PWA)',
    pwaInstalled: 'التطبيق مثبّت ويعمل بوضع التطبيق المستقل.',
    pwaReady: 'يمكنك تثبيت التطبيق على هاتفك للوصول الفوري والتشغيل بدون إنترنت.',
    pwaInstallBtn: 'تثبيت التطبيق الآن',
    pwaIOSHint: 'على الآيفون: اضغط زر المشاركة في Safari ثم اختر «إضافة إلى الشاشة الرئيسية».',
    dataSection: 'البيانات والنسخ الاحتياطي',
    clearHistory: 'مسح سجل المشاهدة',
    clearDownloads: 'مسح سجل التحميلات',
    resetSettings: 'استعادة الإعدادات الافتراضية',
    exportBackup: 'تصدير نسخة احتياطية (JSON)',
    importBackup: 'استيراد نسخة احتياطية',
    importSuccess: 'تم استيراد النسخة الاحتياطية بنجاح',
    importFailed: 'ملف النسخة الاحتياطية غير صالح',
    savedToast: 'تم حفظ الإعدادات',
  },
  pwa: {
    bannerTitle: 'ثبّت تطبيق سينما+',
    bannerDescAndroid: 'تجربة أسرع بملء الشاشة ووصول فوري من شاشتك الرئيسية.',
    bannerDescIOS: 'أضف سينما+ إلى شاشتك الرئيسية لتشغيله كتطبيق مستقل.',
    installNow: 'تثبيت',
    howToInstall: 'طريقة التثبيت',
    later: 'لاحقاً',
    iosGuideTitle: 'التثبيت على iPhone و iPad',
    iosStep1: '1. اضغط على أيقونة المشاركة (Share) في شريط Safari السفلي.',
    iosStep2: '2. مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).',
    offlineBanner: 'أنت غير متصل بالإنترنت — يتم عرض البيانات المحفوظة.',
  },
  watchlist: {
    title: 'قائمتي',
    subtitle: 'أعمالك المحفوظة وما توقّفت عنده في مكان واحد.',
    all: 'الكل',
    series: 'مسلسلات',
    movies: 'أفلام',
    anime: 'أنمي',
    continueTitle: 'متابعة المشاهدة',
    continueSub: 'استكمل المشاهدة فوراً من آخر نقطة',
    clearHistory: 'مسح السجل',
    savedTitle: 'المحفوظات',
    emptyTitle: 'قائمتك فارغة حالياً',
    emptyDesc: 'احفظ الأفلام والمسلسلات التي تود مشاهدتها لاحقاً لتصل إليها بسهولة في أي وقت.',
    explore: 'تصفّح الأعمال',
    noCategoryMatches: 'لا توجد أعمال محفوظة ضمن هذا القسم.',
    showAllSaved: 'عرض جميع المحفوظات',
  },
  search: {
    placeholder: 'ابحث عن فيلم، مسلسل، أو أنمي (بالعربية أو الإنجليزية)...',
    cancel: 'إلغاء',
    recent: 'عمليات البحث الأخيرة',
    clear: 'مسح',
    popular: 'الأكثر بحثاً',
    byGenre: 'تصفّح حسب التصنيف',
    searching: 'جارٍ البحث...',
    noResults: 'لم نعثر على نتائج لـ',
    noResultsSub: 'تحقق من الإملاء أو جرّب البحث بالاسم الإنجليزي للعمل.',
    all: 'الكل',
    movies: 'أفلام',
    series: 'مسلسلات',
    anime: 'أنمي',
  },
  footer: {
    tagline: 'مشاهدة سينمائية هادئة بدون إعلانات',
  },
};

const EN: UIStrings = {
  brandName: 'Cinezo',
  nav: {
    home: 'Home',
    series: 'Series',
    movies: 'Movies',
    anime: 'Anime',
    watchlist: 'Watchlist',
    downloads: 'Downloads',
    settings: 'Settings',
    search: 'Search',
  },
  hero: {
    featured: 'Featured',
    watchNow: 'Watch Now',
    details: 'Details',
    download: 'Download',
    addWatchlist: 'Add to Watchlist',
    removeWatchlist: 'Remove from Watchlist',
    prevSlide: 'Previous Slide',
    nextSlide: 'Next Slide',
  },
  home: {
    continueWatching: 'Continue Watching',
    trendingNow: 'Trending Now',
    trendingSubtitle: 'Newest global series and films leading charts right now',
    topTen: 'Top 10 Picks',
    topTenSubtitle: 'Highest rated and most watched in 2025 – 2026',
    latestSeries: 'Latest Series',
    latestSeriesSubtitle: 'Fresh releases and newly aired episodes',
    latestMovies: 'Latest Movies',
    latestMoviesSubtitle: 'Newest cinema highlights ready to stream',
    animeSpotlight: 'Anime Spotlight',
    animeSubtitle: 'Top trending seasons with modern Arabic & English subtitles',
    arabicWorks: 'Arabic Series & Ramadan',
    arabicWorksSub: 'Newest Arabic series & films enriched with official posters and cast',
    asianDramas: 'Asian & Korean Dramas',
    asianDramasSub: 'Latest Korean, Japanese, Chinese & Turkish series with Arabic subs',
    winterShelf: 'Winter & Snow Collection',
    winterShelfSub: 'Atmospheric winter movies and series curated for cold nights',
    portalAll: 'All',
    portalWinter: 'Winter & Snow',
    portalArabic: 'Arabic & Ramadan',
    portalAsian: 'Asian & K-Drama',
    portalGlobal: 'Global',
    portalMovies: 'Movies',
    portalAnime: 'Anime',
    browseGenres: 'Browse by Genre',
    topRatedSeries: 'Critically Acclaimed Series',
    acclaimedMovies: 'Essential Cinema',
    viewAll: 'View All',
    loadErrorTitle: 'Unable to load catalog right now',
    loadErrorDesc: 'Please check your internet connection and try again.',
    retry: 'Retry',
  },
  browse: {
    seriesTitle: 'Series',
    seriesSubtitle: 'Newest 2025–2026 global TV series with full seasons and episode downloads.',
    moviesTitle: 'Movies',
    moviesSubtitle: 'Latest cinema releases and acclaimed films, ad-free.',
    animeTitle: 'Anime',
    animeSubtitle: 'Trending and top-rated anime series and films.',
    airingToday: 'Airing Today',
    airingTodaySub: 'New episodes released today',
    sortPopular: 'Trending & Latest',
    sortRating: 'Top Rated',
    sortNewest: 'Release Year',
    all: 'All',
    availableWorks: 'titles available',
    noMatches: 'No titles match this genre',
    noMatchesSub: 'Try picking another genre or viewing all titles.',
    showAll: 'Show All',
    loadMore: 'Load More',
    loadingMore: 'Loading...',
  },
  detail: {
    back: 'Back',
    close: 'Close',
    watchNow: 'Watch Now',
    resumeMovie: 'Resume Film',
    download: 'Download',
    downloadSeason: 'Download Full Season',
    trailer: 'Trailer',
    inWatchlist: 'In Watchlist',
    addToWatchlist: 'Watchlist',
    share: 'Share',
    copyLink: 'Copy Link',
    linkCopied: 'Shareable link copied to clipboard',
    episodes: 'Episodes',
    readMore: 'Read more',
    showLess: 'Show less',
    cast: 'Cast',
    characters: 'Main Characters',
    aboutWork: 'About',
    genre: 'Genre',
    releaseYear: 'Release Year',
    duration: 'Runtime',
    avgEpisode: 'Episode Length',
    originalLang: 'Original Language',
    director: 'Director',
    production: 'Network / Studio',
    relatedWorks: 'Related Titles',
    relatedSubtitle: 'You might also enjoy',
    episodeWord: 'Episode',
    startFirstEpisode: 'Start watching from Episode 1 right away.',
    playFirstEpisode: 'Play Episode 1',
  },
  download: {
    title: 'Download to Your Device',
    subtitleMovie: 'Pick your quality to save the video file directly to your browser downloads.',
    subtitleSeries: 'Save a single episode or the full season straight to your device.',
    modeEpisode: 'Episode',
    modeSeason: 'Full Season',
    chooseQuality: 'Quality',
    chooseSeason: 'Season',
    selectedCount: 'episodes',
    startDownload: 'Download File',
    startBatch: 'Download Full Season',
    startedNotice: 'Direct file download started in your browser',
    batchStartedNotice: 'Season downloads started directly in your browser',
    unavailable: 'Direct download is currently unavailable for this title.',
    emptyTitle: 'No offline downloads yet',
    emptyDesc: 'Movies and episodes you download are stored locally so you can watch anytime without internet.',
    pageTitle: 'Offline Downloads',
    pageSubtitle: 'Watch your saved movies and episodes directly inside the player, offline.',
    clearAll: 'Delete All',
    watchOffline: 'Watch Offline',
    offlineBadge: 'Available Offline',
    pause: 'Pause',
    resume: 'Resume',
    retry: 'Retry',
    remove: 'Delete',
    queued: 'Queued',
    resolving: 'Preparing...',
    downloading: 'Downloading',
    paused: 'Paused',
    failed: 'Download failed',
    storageUsed: 'Storage Used',
    alreadySaved: 'Saved and ready to play offline',
    backToLibrary: 'Back to Downloads Library',
    seriesEpisodesCount: 'episodes saved',
    seasonCount: 'seasons',
    deleteSeries: 'Delete Full Series',
    quotaError: 'Device storage full. Delete some downloads and retry.',
    readyCount: 'Ready Offline',
    downloadingCount: 'Downloading',
  },
  player: {
    back: 'Back',
    prevEp: 'Prev',
    nextEp: 'Next Episode',
    episodes: 'Episodes',
    download: 'Download',
    restart: 'Restart',
    switchServer: 'Switch Server',
    serversTitle: 'Choose Playback Server',
    preparing: 'Preparing stream...',
    unavailableTitle: 'Currently unavailable for streaming',
    unavailableDesc: 'Our catalog updates continuously. Please choose another title.',
    backToBrowse: 'Back to Browse',
    nowPlaying: 'Now Playing',
    offlineMode: 'Offline Local Playback',
    subtitlesOff: 'Subtitles Off',
    speed: 'Speed',
  },
  settings: {
    title: 'Settings & Workspace',
    subtitle: 'Full SaaS control center for language, Arabic & global catalogs, offline storage, and mobile dock.',
    tabGeneral: 'General & Language',
    tabPlayer: 'Player & Sources',
    tabDownloads: 'Downloads & Storage',
    tabAppearance: 'Appearance & Dock',
    tabData: 'App & Backup',
    languageSection: 'Language & Layout Direction',
    languageDesc: 'Switch interface language between Arabic (RTL) and English (LTR).',
    arabicLabel: 'العربية',
    englishLabel: 'English',
    sourcesSection: 'Servers, Subtitles & Catalog Priority',
    sourcesDesc: 'Configure default server, anime/movie subtitle language, and source priority.',
    defaultServer: 'Default Stream Server',
    defaultQuality: 'Preferred Download Quality',
    defaultSubtitles: 'Default Subtitle Language',
    subtitlesAr: 'Arabic (Auto)',
    subtitlesEn: 'English',
    subtitlesOff: 'Off',
    sourcePriority: 'Home Catalog Priority',
    priorityBalanced: 'Balanced (Arabic + Global)',
    priorityArabic: 'Arabic & Asian First',
    priorityGlobal: 'Global Hits First',
    wifiOnlyDownloads: 'Download on Wi-Fi Only',
    wifiOnlyDesc: 'Prevent cellular data usage when downloading full seasons.',
    storageSection: 'Offline Storage Quota',
    storagePersisted: 'Persistent storage granted — downloads protected by browser',
    storageTransient: 'Temporary quota — install app to protect saved videos',
    autoPlayNext: 'Quick Episode Transitions',
    autoPlayNextDesc: 'Enable seamless next/previous episode controls in player.',
    saveProgress: 'Save Watch Progress Locally',
    saveProgressDesc: 'Keep resume timestamps and watched episodes on this device.',
    mobileBarSection: 'Mobile Bottom Bar Customization',
    mobileBarDesc: 'Choose 2 to 5 shortcuts for your mobile thumb dock and reorder them.',
    enableMobileBar: 'Show Mobile Bottom Bar',
    barStyle: 'Button Presentation',
    barStyleLabeled: 'Icons + Labels',
    barStyleCompact: 'Icons Only (Minimal)',
    customizeButtons: 'Visible Buttons & Order',
    buttonsHint: 'Enable 2 to 5 buttons and reorder them with arrows.',
    livePreview: 'Live Mobile Bar Preview',
    displaySection: 'Grid & Card Appearance',
    gridDensity: 'Browse Grid Density',
    densityComfortable: 'Comfortable (Standard)',
    densityCompact: 'Compact (More Columns)',
    showRatings: 'Show Rating Scores on Cards',
    pwaSection: 'Install App (PWA)',
    pwaInstalled: 'Installed and running in standalone app mode.',
    pwaReady: 'Install on your device for instant fullscreen access and offline viewing.',
    pwaInstallBtn: 'Install App Now',
    pwaIOSHint: 'On iPhone: tap Share in Safari, then choose "Add to Home Screen".',
    dataSection: 'Library & Data Backup',
    clearHistory: 'Clear Watch History',
    clearDownloads: 'Clear Download History',
    resetSettings: 'Reset Settings to Default',
    exportBackup: 'Export Library Backup (JSON)',
    importBackup: 'Import Backup (JSON)',
    importSuccess: 'Backup imported successfully',
    importFailed: 'Invalid backup file',
    savedToast: 'Settings saved',
  },
  pwa: {
    bannerTitle: 'Install Cinezo+ App',
    bannerDescAndroid: 'Faster fullscreen cinema experience right from your home screen.',
    bannerDescIOS: 'Add Cinezo+ to your home screen for standalone app mode.',
    installNow: 'Install',
    howToInstall: 'How to Install',
    later: 'Later',
    iosGuideTitle: 'Install on iPhone & iPad',
    iosStep1: '1. Tap the Share button in Safari bottom toolbar.',
    iosStep2: '2. Scroll down and tap "Add to Home Screen".',
    offlineBanner: 'You are offline — showing cached data.',
  },
  watchlist: {
    title: 'Watchlist',
    subtitle: 'Saved titles and resume history in one place.',
    all: 'All',
    series: 'Series',
    movies: 'Movies',
    anime: 'Anime',
    continueTitle: 'Continue Watching',
    continueSub: 'Resume right where you left off',
    clearHistory: 'Clear History',
    savedTitle: 'Saved',
    emptyTitle: 'Your watchlist is empty',
    emptyDesc: 'Save movies and series to access them easily anytime.',
    explore: 'Explore Titles',
    noCategoryMatches: 'No saved titles in this category.',
    showAllSaved: 'Show All Saved',
  },
  search: {
    placeholder: 'Search movies, series, or anime (Arabic or English)...',
    cancel: 'Cancel',
    recent: 'Recent Searches',
    clear: 'Clear',
    popular: 'Popular Searches',
    byGenre: 'Browse by Genre',
    searching: 'Searching...',
    noResults: 'No results found for',
    noResultsSub: 'Check spelling or try searching the original title.',
    all: 'All',
    movies: 'Movies',
    series: 'Series',
    anime: 'Anime',
  },
  footer: {
    tagline: 'Quiet ad-free cinema streaming',
  },
};

export function getStrings(lang: AppLanguage): UIStrings {
  return lang === 'en' ? EN : AR;
}

export function getDockItemLabel(id: MobileDockItemId, lang: AppLanguage): string {
  const s = getStrings(lang).nav;
  return s[id];
}
