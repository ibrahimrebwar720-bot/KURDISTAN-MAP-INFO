import type { KurdishDistrictItem } from '../kurdishDistrictsData';

const q = (
  id: string,
  provinceId: string,
  name: string,
  nameEn: string,
  lat: number,
  lng: number,
  aliases: string[],
  radiusDeg = 0.052
): KurdishDistrictItem => ({
  id,
  provinceId,
  kind: 'district',
  name,
  nameEn,
  lat,
  lng,
  radiusDeg,
  aliases,
});

const n = (
  id: string,
  provinceId: string,
  parentDistrictId: string,
  name: string,
  nameEn: string,
  lat: number,
  lng: number,
  aliases: string[],
  radiusDeg = 0.032
): KurdishDistrictItem => ({
  id,
  provinceId,
  kind: 'subdistrict',
  parentDistrictId,
  name,
  nameEn,
  lat,
  lng,
  radiusDeg,
  aliases,
});

/**
 * باشووری کوردستان (South Kurdistan / Bashur)
 * هەموو قەزا و ناحیەکانی: دهۆک، هەولێر، سلێمانی و هەڵەبجە، کەرکووک، گەرمیان/خانەقین/مەندەلی/خورماتوو/بەدرە و جەسان، شنگال و دەشتی نەینەوا
 */
export const SOUTH_KURDISTAN_DISTRICTS: KurdishDistrictItem[] = [
  // =========================================================================
  // 1. پارێزگای دهۆک (Duhok) — ٧ قەزا و ٢١ ناحیە (بە زاخۆوە)
  // =========================================================================
  q('duhok_center', 'duhok', 'ناوەندی دهۆک', 'Duhok Center', 36.8669, 42.9885, ['دهۆک', 'دهوك', 'Duhok', 'Dohuk', 'Dihok', 'ناوەندی دهۆک']),
  n('duhok_zawita', 'duhok', 'duhok_center', 'زاویتە', 'Zawita', 36.9061, 43.1419, ['زاویتە', 'زاويتة', 'Zawita', 'Zewita']),
  n('duhok_mangish', 'duhok', 'duhok_center', 'مانگێشک', 'Mangish', 37.0342, 43.0928, ['مانگێشک', 'مانكيش', 'Mangish', 'Mangesh'], 0.034),

  q('duhok_amedi', 'duhok', 'ئامێدی', 'Amedi (Amadiya)', 37.0925, 43.4872, ['ئامێدی', 'آمیدی', 'العمادية', 'Amedi', 'Amadiya', 'Amêdî', 'بەهدینان', 'بادینان'], 0.055),
  n('duhok_sersink', 'duhok', 'duhok_amedi', 'سەرسنک', 'Sarsink', 37.0439, 43.3469, ['سەرسنک', 'سرسنك', 'Sarsink', 'Sersink']),
  n('duhok_deraluk', 'duhok', 'duhok_amedi', 'دێرەلووک', 'Deraluk', 37.0583, 43.6503, ['دێرەلووک', 'دێرەلوک', 'دیرلوك', 'Deraluk', 'Dereluk'], 0.035),
  n('duhok_sheladize', 'duhok', 'duhok_amedi', 'شێلادزێ', 'Sheladize', 37.0406, 43.7889, ['شێلادزێ', 'شيلادزي', 'Sheladize', 'Shiladze'], 0.035),
  n('duhok_bamerni', 'duhok', 'duhok_amedi', 'بامەڕنێ', 'Bamarni', 37.1181, 43.2689, ['بامەڕنێ', 'بامرني', 'Bamarni', 'Bamerni']),
  n('duhok_kani_masi', 'duhok', 'duhok_amedi', 'کانی ماسێ', 'Kani Masi', 37.2275, 43.4414, ['کانی ماسێ', 'كاني ماسي', 'Kani Masi', 'Kanî Masî'], 0.035),
  n('duhok_chamanki', 'duhok', 'duhok_amedi', 'چەمانکێ', 'Chamanki', 36.9358, 43.4425, ['چەمانکێ', 'جمانكي', 'Chamanki'], 0.034),

  q('duhok_zakho', 'duhok', 'زاخۆ', 'Zakho', 37.1445, 42.6814, ['زاخۆ', 'زاخو', 'Zakho', 'Zaxo'], 0.055),
  n('duhok_batifa', 'duhok', 'duhok_zakho', 'باتیفا', 'Batifa', 37.1856, 43.0086, ['باتیفا', 'باطيفا', 'Batifa'], 0.034),
  n('duhok_darkar', 'duhok', 'duhok_zakho', 'دەرکار', 'Darkar', 37.2111, 42.7858, ['دەرکار', 'دركار', 'Darkar']),
  n('duhok_rizgari_zakho', 'duhok', 'duhok_zakho', 'ڕزگاری (ئیبراهیم خەلیل)', 'Rizgari (Ibrahim Khalil)', 37.1369, 42.5731, ['ڕزگاری', 'ئیبراهیم خەلیل', 'إبراهيم الخليل', 'Rizgari', 'Ibrahim Khalil']),
  n('duhok_hizawa', 'duhok', 'duhok_zakho', 'هیزاوا', 'Hizawa', 37.0908, 42.6956, ['هیزاوا', 'هيزاوا', 'Hizawa']),

  q('duhok_sumel', 'duhok', 'سێمێل', 'Sumel (Semel)', 36.8581, 42.8492, ['سێمێل', 'سميل', 'Sumel', 'Semel'], 0.048),
  n('duhok_batel', 'duhok', 'duhok_sumel', 'باتێل', 'Batel', 36.9564, 42.7103, ['باتێل', 'باتيل', 'Batel']),
  n('duhok_fayda', 'duhok', 'duhok_sumel', 'فایدە', 'Fayda', 36.7486, 42.9467, ['فایدە', 'فايدة', 'Fayda', 'Faida']),

  q('duhok_akre', 'duhok', 'ئاکرێ', 'Akre (Aqrah)', 36.7436, 43.8931, ['ئاکرێ', 'عقرة', 'Akre', 'Aqrah', 'Akrê'], 0.055),
  n('duhok_dinarta', 'duhok', 'duhok_akre', 'دینارتە', 'Dinarta', 36.8617, 43.9222, ['دینارتە', 'دينارتة', 'Dinarta'], 0.035),
  n('duhok_bijil', 'duhok', 'duhok_akre', 'بجیل', 'Bijil', 36.7689, 44.0314, ['بجیل', 'بجيل', 'Bijil']),
  n('duhok_girdasen', 'duhok', 'duhok_akre', 'گردەسێن', 'Girdasen', 36.6889, 43.7706, ['گردەسێن', 'کردسین', 'Girdasen', 'Girdesin']),

  q('duhok_bardarash', 'duhok', 'بەردەڕەش', 'Bardarash', 36.5061, 43.5839, ['بەردەڕەش', 'بردرش', 'Bardarash']),
  n('duhok_rovia', 'duhok', 'duhok_bardarash', 'ڕوڤیا', 'Rovia', 36.6258, 43.6589, ['ڕوڤیا', 'روفيا', 'Rovia']),
  n('duhok_kalak_bardarash', 'duhok', 'duhok_bardarash', 'کەڵەکچی', 'Kalakchi', 36.6939, 43.4792, ['کەڵەکچی', 'كلكجي', 'Kalakchi']),
  n('duhok_daratun', 'duhok', 'duhok_bardarash', 'دارەتوو (بەردەڕەش)', 'Daratu (Bardarash)', 36.4472, 43.6561, ['دارەتوو', 'دارتو', 'Daratu', 'Daretû']),

  q('duhok_sheikhan', 'duhok', 'شێخان (لالش)', 'Sheikhan (Lalish)', 36.6956, 43.3522, ['شێخان', 'شيخان', 'لالش', 'Sheikhan', 'Shikhan', 'Lalish'], 0.05),
  n('duhok_atrush', 'duhok', 'duhok_sheikhan', 'ئەترووش', 'Atrush', 36.8469, 43.3292, ['ئەترووش', 'أتروش', 'Atrush'], 0.034),
  n('duhok_qasrok', 'duhok', 'duhok_sheikhan', 'قەسرۆک', 'Qasrok', 36.6883, 43.5625, ['قەسرۆک', 'قصروك', 'Qasrok']),
  n('duhok_zilkan', 'duhok', 'duhok_sheikhan', 'زێلکان (باعدرێ)', 'Zilkan (Baadre)', 36.6525, 43.3328, ['زێلکان', 'باعدرێ', 'باعذرة', 'Zilkan', 'Baadre']),

  // =========================================================================
  // 2. پارێزگای هەولێر (Erbil) — ١٠ قەزا و هەموو ناحیەکان (بە ئیدارەی سۆرانەوە)
  // =========================================================================
  q('erbil_center', 'erbil', 'ناوەندی هەولێر', 'Erbil Center', 36.1912, 44.0091, ['هەولێر', 'اربیل', 'Erbil', 'Hawler', 'Hewlêr', 'قەڵای هەولێر']),
  n('erbil_bahirka', 'erbil', 'erbil_center', 'بەحرکە', 'Bahirka', 36.3069, 44.0358, ['بەحرکە', 'بحركة', 'Bahirka']),
  n('erbil_ankawa', 'erbil', 'erbil_center', 'عەنکاوە', 'Ankawa', 36.2286, 43.9947, ['عەنکاوە', 'عنكاوا', 'Ankawa', 'Ainkawa'], 0.025),
  n('erbil_shamamk', 'erbil', 'erbil_center', 'شەمامک', 'Shamamk', 36.0206, 43.9139, ['شەمامک', 'شمامك', 'Shamamk'], 0.034),

  q('erbil_dashti_hawler', 'erbil', 'دەشتی هەولێر (بنەسڵاوە)', 'Dashti Hawler (Bnaslawa)', 36.1536, 44.1156, ['دەشتی هەولێر', 'بنەسڵاوە', 'بنصلاوة', 'Dashti Hawler', 'Bnaslawa'], 0.048),
  n('erbil_kasnazan', 'erbil', 'erbil_dashti_hawler', 'کەسنەزان', 'Kasnazan', 36.2072, 44.1325, ['کەسنەزان', 'كسنزان', 'Kasnazan'], 0.03),
  n('erbil_qushtapa', 'erbil', 'erbil_dashti_hawler', 'قوشتەپە', 'Qushtapa', 36.0008, 44.0339, ['قوشتەپە', 'قوشتبة', 'Qushtapa'], 0.034),
  n('erbil_daratu', 'erbil', 'erbil_dashti_hawler', 'دارەتوو', 'Daratu', 36.1208, 44.0419, ['دارەتوو', 'دارتو', 'Daratu'], 0.028),

  q('erbil_shaqlawa', 'erbil', 'شەقڵاوە', 'Shaqlawa', 36.4047, 44.3258, ['شەقڵاوە', 'شقلاوة', 'Shaqlawa']),
  n('erbil_pirmam', 'erbil', 'erbil_shaqlawa', 'پیرمام (سەڵاحەدین)', 'Pirmam (Salahaddin)', 36.3742, 44.2053, ['پیرمام', 'سەڵاحەدین', 'مصيف صلاح الدين', 'Pirmam', 'Salahaddin']),
  n('erbil_harir', 'erbil', 'erbil_shaqlawa', 'هەریر', 'Harir', 36.5514, 44.3653, ['هەریر', 'حرير', 'Harir'], 0.034),
  n('erbil_hiran', 'erbil', 'erbil_shaqlawa', 'هیران و بالیسان', 'Hiran & Balisan', 36.2839, 44.4969, ['هیران', 'بالیسان', 'Hiran', 'Balisan'], 0.035),
  n('erbil_basa', 'erbil', 'erbil_shaqlawa', 'باسرمە', 'Basirma', 36.5042, 44.2944, ['باسرمە', 'باسرمة', 'Basirma']),
  n('erbil_balisan', 'erbil', 'erbil_shaqlawa', 'بالیسان', 'Balisan', 36.3653, 44.5425, ['بالیسان', 'باليسان', 'Balisan']),

  q('erbil_soran', 'erbil', 'سۆران (دیانا)', 'Soran (Diana)', 36.6528, 44.5439, ['سۆران', 'دیانا', 'سوران', 'Soran', 'Diana'], 0.055),
  n('erbil_khalifan', 'erbil', 'erbil_soran', 'خەلیفان', 'Khalifan', 36.6075, 44.4053, ['خەلیفان', 'خليفان', 'Khalifan', 'گەلی عەلی بەگ'], 0.034),
  n('erbil_sidakan', 'erbil', 'erbil_soran', 'سیدەکان', 'Sidakan', 36.8031, 44.6514, ['سیدەکان', 'سيدكان', 'Sidakan', 'Sidekan', 'برادۆست'], 0.04),
  n('erbil_diyana', 'erbil', 'erbil_soran', 'دیانا', 'Diana', 36.6669, 44.5656, ['دیانا', 'ديانا', 'Diana'], 0.028),

  q('erbil_rawanduz', 'erbil', 'ڕەواندز', 'Rawanduz', 36.6122, 44.5244, ['ڕەواندز', 'ڕواندز', 'رواندوز', 'Rawanduz', 'Rowanduz'], 0.048),
  n('erbil_warte', 'erbil', 'erbil_rawanduz', 'وەرتێ', 'Warte', 36.4947, 44.7594, ['وەرتێ', 'ورتي', 'Warte'], 0.034),

  q('erbil_choman', 'erbil', 'چۆمان (باڵەکایەتی)', 'Choman (Balakayati)', 36.6356, 44.8886, ['چۆمان', 'جومان', 'باڵەکایەتی', 'Choman', 'Balakayati']),
  n('erbil_haji_omaran', 'erbil', 'erbil_choman', 'حاجی ئۆمەران', 'Haji Omaran', 36.6708, 45.0394, ['حاجی ئۆمەران', 'حاج عمران', 'Haji Omaran']),
  n('erbil_qasre', 'erbil', 'erbil_choman', 'قەسرێ', 'Qasre', 36.5614, 44.8289, ['قەسرێ', 'قصري', 'Qasre']),
  n('erbil_galala', 'erbil', 'erbil_choman', 'گەڵاڵە', 'Galala', 36.6156, 44.8031, ['گەڵاڵە', 'گلالە', 'كلالة', 'Galala']),
  n('erbil_smilan', 'erbil', 'erbil_choman', 'سمێلان', 'Smilan', 36.6836, 44.7647, ['سمێلان', 'سميلان', 'Smilan']),

  q('erbil_mergasor', 'erbil', 'مێرگەسۆر', 'Mergasor', 36.8358, 44.3042, ['مێرگەسۆر', 'ميركةسور', 'Mergasor'], 0.055),
  n('erbil_barzan', 'erbil', 'erbil_mergasor', 'بارزان', 'Barzan', 36.9156, 44.0417, ['بارزان', 'Barzan'], 0.038),
  n('erbil_mazna', 'erbil', 'erbil_mergasor', 'مەزنێ', 'Mazna', 36.8342, 44.4425, ['مەزنێ', 'مزني', 'Mazna']),
  n('erbil_shirwan_mazin', 'erbil', 'erbil_mergasor', 'شێروان مەزن', 'Shirwan Mazin', 36.9258, 44.2056, ['شێروان مەزن', 'شيروان مزن', 'Shirwan Mazin']),
  n('erbil_piran', 'erbil', 'erbil_mergasor', 'پیران', 'Piran', 36.8936, 44.3369, ['پیران', 'بيران', 'Piran']),
  n('erbil_goratu', 'erbil', 'erbil_mergasor', 'گۆڕەتوو', 'Goratu', 36.7986, 44.1981, ['گۆڕەتوو', 'كورتو', 'Goratu']),

  q('erbil_koya', 'erbil', 'کۆیە', 'Koya (Koysinjaq)', 36.0828, 44.6289, ['کۆیە', 'كويسنجق', 'Koya', 'Koysinjaq', 'Koye'], 0.055),
  n('erbil_taqtaq', 'erbil', 'erbil_koya', 'تەقتەق', 'Taqtaq', 35.8872, 44.5789, ['تەقتەق', 'طقطق', 'Taqtaq'], 0.034),
  n('erbil_degala', 'erbil', 'erbil_koya', 'دێگەڵە (شۆڕش)', 'Degala (Shorsh)', 36.1783, 44.3917, ['دێگەڵە', 'شۆڕش', 'ديكلة', 'Degala', 'Shorsh']),
  n('erbil_sakta', 'erbil', 'erbil_koya', 'سکتان', 'Saktan', 36.1436, 44.6644, ['سکتان', 'سكتان', 'Saktan']),
  n('erbil_ashti_koya', 'erbil', 'erbil_koya', 'ئاشتی (کۆیە)', 'Ashti (Koya)', 35.9939, 44.6647, ['ئاشتی', 'آشتي', 'Ashti']),
  n('erbil_sigirdkan', 'erbil', 'erbil_koya', 'سێگردکان', 'Sigirdkan', 35.8536, 44.4394, ['سێگردکان', 'سيكردكان', 'Sigirdkan']),

  q('erbil_khabat', 'erbil', 'خەبات', 'Khabat', 36.2719, 43.6714, ['خەبات', 'خبات', 'Khabat'], 0.048),
  n('erbil_kalak', 'erbil', 'erbil_khabat', 'کەڵەک (ڕزگاری)', 'Kalak (Rizgari)', 36.2656, 43.6431, ['کەڵەک', 'ڕزگاری', 'كلك', 'Kalak'], 0.03),
  n('erbil_darashakran', 'erbil', 'erbil_khabat', 'دارەشەکران', 'Darashakran', 36.4408, 43.8292, ['دارەشەکران', 'دارشكران', 'Darashakran']),
  n('erbil_kewirgosk', 'erbil', 'erbil_khabat', 'کەورگۆسک', 'Kawrgosk', 36.3389, 43.7819, ['کەورگۆسک', 'كوركوسك', 'Kawrgosk']),

  q('erbil_makhmur', 'erbil', 'مەخموور', 'Makhmur', 35.7753, 43.5808, ['مەخموور', 'مخمور', 'Makhmur', 'Mexmûr'], 0.055),
  n('erbil_gwer', 'erbil', 'erbil_makhmur', 'گوێڕ', 'Gwer', 36.0406, 43.5169, ['گوێڕ', 'كوير', 'Gwer'], 0.034),
  n('erbil_qeraj', 'erbil', 'erbil_makhmur', 'قەراج', 'Qeraj', 35.6914, 43.5042, ['قەراج', 'قراج', 'Qeraj']),
  n('erbil_dibaga', 'erbil', 'erbil_makhmur', 'دیبەگە', 'Dibaga', 35.8442, 43.7911, ['دیبەگە', 'ديبكة', 'Dibaga']),
  n('erbil_sargaran', 'erbil', 'erbil_makhmur', 'سەرگەڕان', 'Sargaran', 35.6119, 43.8542, ['سەرگەڕان', 'سركران', 'Sargaran']),

  // =========================================================================
  // 3. پارێزگای سلێمانی و هەڵەبجە (Sulaymaniyah & Halabja) — هەموو قەزا و ناحیەکان
  // =========================================================================
  q('sul_center', 'sulaymaniyah', 'ناوەندی سلێمانی', 'Sulaymaniyah Center', 35.5615, 45.4354, ['سلێمانی', 'السليمانية', 'Sulaymaniyah', 'Slemani', 'Silêmanî']),
  n('sul_bazian', 'sulaymaniyah', 'sul_center', 'بازیان', 'Bazian', 35.5889, 45.1408, ['بازیان', 'بازيان', 'Bazian', 'دەربەندی بازیان'], 0.034),
  n('sul_bakrajo', 'sulaymaniyah', 'sul_center', 'بەکرەجۆ', 'Bakrajo', 35.5453, 45.3519, ['بەکرەجۆ', 'بكرجو', 'Bakrajo'], 0.03),
  n('sul_tanjero', 'sulaymaniyah', 'sul_center', 'تانجەرۆ (عەربەت)', 'Tanjero (Arbat)', 35.4244, 45.5767, ['تانجەرۆ', 'عەربەت', 'عربت', 'Tanjero', 'Arbat']),

  q('sul_chamchamal', 'sulaymaniyah', 'چەمچەماڵ', 'Chamchamal', 35.5336, 44.8342, ['چەمچەماڵ', 'جمجمال', 'Chamchamal', 'چەرمۆ', 'جەرمۆ'], 0.055),
  n('sul_aghjalar', 'sulaymaniyah', 'sul_chamchamal', 'ئاغجەلەر', 'Aghjalar', 35.7364, 44.8639, ['ئاغجەلەر', 'أغجلر', 'Aghjalar'], 0.035),
  n('sul_sangaw', 'sulaymaniyah', 'sul_chamchamal', 'سەنگاو', 'Sangaw', 35.2914, 45.1828, ['سەنگاو', 'سنكاو', 'Sangaw'], 0.038),
  n('sul_shorsh_cham', 'sulaymaniyah', 'sul_chamchamal', 'شۆڕش (چەمچەماڵ)', 'Shorsh (Chamchamal)', 35.5175, 44.8556, ['شۆڕش', 'Shorsh']),
  n('sul_takya', 'sulaymaniyah', 'sul_chamchamal', 'تەکیەی کاکەمەند', 'Takya', 35.6119, 44.9508, ['تەکیە', 'تکیە', 'تكية', 'Takya']),
  n('sul_qadir_karam', 'sulaymaniyah', 'sul_chamchamal', 'قادر کەرەم', 'Qadir Karam', 35.1444, 44.8556, ['قادر کەرەم', 'قادر كرم', 'Qadir Karam'], 0.035),

  q('sul_dukan', 'sulaymaniyah', 'دووکان', 'Dukan', 35.9519, 44.9564, ['دووکان', 'دوكان', 'Dukan', 'Dokan']),
  n('sul_piramagrun', 'sulaymaniyah', 'sul_dukan', 'پیرەمەگرون', 'Piramagrun', 35.7544, 45.1464, ['پیرەمەگرون', 'بيرةمكرون', 'Piramagrun'], 0.034),
  n('sul_khalkan', 'sulaymaniyah', 'sul_dukan', 'خەلەکان', 'Khalkan', 36.0269, 44.8414, ['خەلەکان', 'خلكان', 'Khalkan'], 0.034),
  n('sul_surdash', 'sulaymaniyah', 'sul_dukan', 'سوورداش', 'Surdash', 35.8142, 45.1117, ['سوورداش', 'سرداش', 'Surdash']),
  n('sul_bingird', 'sulaymaniyah', 'sul_dukan', 'بنگرد', 'Bingird', 36.0597, 45.0197, ['بنگرد', 'بنكرد', 'Bingird']),
  n('sul_khidran', 'sulaymaniyah', 'sul_dukan', 'خدران', 'Khidran', 36.0858, 44.8969, ['خدران', 'Khidran']),

  q('sul_ranya', 'sulaymaniyah', 'ڕانیە (بیتوێن)', 'Ranya (Bitwen)', 36.2564, 44.8825, ['ڕانیە', 'رانية', 'بیتوێن', 'Ranya', 'Rania']),
  n('sul_chwarqurna', 'sulaymaniyah', 'sul_ranya', 'چوارقوڕنە', 'Chwarqurna', 36.2156, 44.8125, ['چوارقوڕنە', 'جوارقرنة', 'Chwarqurna']),
  n('sul_hajiawa', 'sulaymaniyah', 'sul_ranya', 'حاجیاوا', 'Hajiawa', 36.2289, 44.7839, ['حاجیاوا', 'حاجياوا', 'Hajiawa'], 0.03),
  n('sul_betwata', 'sulaymaniyah', 'sul_ranya', 'بێتوواتە (سەرکەپکان)', 'Betwata', 36.3228, 44.7492, ['بێتوواتە', 'سەرکەپکان', 'Betwata', 'Sarkapkan']),
  n('sul_sarkapkan', 'sulaymaniyah', 'sul_ranya', 'سەرکەپکان', 'Sarkapkan', 36.3408, 44.8886, ['سەرکەپکان', 'سركبكان', 'Sarkapkan']),

  q('sul_pishdar', 'sulaymaniyah', 'پشدەر (قەڵادزێ)', 'Pishdar (Qaladize)', 36.1856, 45.1258, ['پشدەر', 'قەڵادزێ', 'قلعة دزة', 'Pishdar', 'Qaladize'], 0.055),
  n('sul_sangasar', 'sulaymaniyah', 'sul_pishdar', 'سەنگەسەر', 'Sangasar', 36.2417, 44.9961, ['سەنگەسەر', 'سنكسر', 'Sangasar'], 0.034),
  n('sul_zharawa', 'sulaymaniyah', 'sul_pishdar', 'ژاراوە', 'Zharawa', 36.2336, 45.0608, ['ژاراوە', 'ژاراوة', 'Zharawa']),
  n('sul_helsho', 'sulaymaniyah', 'sul_pishdar', 'هێڵشۆ', 'Helsho', 36.2169, 45.2206, ['هێڵشۆ', 'هيلشو', 'Helsho']),
  n('sul_isewa', 'sulaymaniyah', 'sul_pishdar', 'ئیسێوە', 'Isewa', 36.1031, 45.1775, ['ئیسێوە', 'إيسيوة', 'Isewa']),
  n('sul_hero', 'sulaymaniyah', 'sul_pishdar', 'هێرۆ', 'Hero', 36.1439, 45.2669, ['هێرۆ', 'هيرو', 'Hero']),

  q('sul_sharbazher', 'sulaymaniyah', 'شارباژێڕ (چوارتا)', 'Sharbazher (Chwarta)', 35.7244, 45.5736, ['شارباژێڕ', 'چوارتا', 'شربازير', 'Sharbazher', 'Chwarta']),
  n('sul_sitaq', 'sulaymaniyah', 'sul_sharbazher', 'سیتەک', 'Sitak', 35.6361, 45.5158, ['سیتەک', 'سيتك', 'Sitak']),
  n('sul_siwail', 'sulaymaniyah', 'sul_sharbazher', 'سیوەیل (باسنێ)', 'Siwail', 35.7747, 45.6769, ['سیوەیل', 'باسنێ', 'Siwail', 'Basne']),
  n('sul_zalan', 'sulaymaniyah', 'sul_sharbazher', 'زەلان', 'Zalan', 35.8058, 45.5453, ['زەلان', 'زلان', 'Zalan']),
  n('sul_gapilon', 'sulaymaniyah', 'sul_sharbazher', 'گاپیلۆن', 'Gapilon', 35.7867, 45.3886, ['گاپیلۆن', 'كابيلون', 'Gapilon']),

  q('sul_mawat', 'sulaymaniyah', 'ماوەت', 'Mawat', 35.9019, 45.4083, ['ماوەت', 'ماوت', 'Mawat'], 0.048),
  q('sul_penjwin', 'sulaymaniyah', 'پێنجوێن', 'Penjwin', 35.6203, 45.9492, ['پێنجوێن', 'بنجوين', 'Penjwin']),
  n('sul_garmak', 'sulaymaniyah', 'sul_penjwin', 'گەرمک', 'Garmak', 35.7025, 45.8878, ['گەرمک', 'كرمك', 'Garmak']),
  n('sul_nalparez', 'sulaymaniyah', 'sul_penjwin', 'ناڵپارێز', 'Nalparez', 35.5128, 45.8994, ['ناڵپارێز', 'نالباريز', 'Nalparez']),

  q('sul_sayed_sadiq', 'sulaymaniyah', 'سەیدسادق', 'Sayed Sadiq', 35.3519, 45.8686, ['سەیدسادق', 'سید صادق', 'Sayed Sadiq'], 0.048),
  n('sul_siruchik', 'sulaymaniyah', 'sul_sayed_sadiq', 'سروچک (بەرزنجە)', 'Siruchik (Barzinja)', 35.5378, 45.7094, ['سروچک', 'بەرزنجە', 'برزنجه', 'Siruchik', 'Barzinja']),

  q('sul_sharazoor', 'sulaymaniyah', 'شارەزوور (هەڵەبجەی تازە)', 'Sharazoor (Zarayen)', 35.3169, 45.7753, ['شارەزوور', 'هەڵەبجەی تازە', 'زەڕایەن', 'Sharazoor', 'Zarayen'], 0.048),
  n('sul_warmawa', 'sulaymaniyah', 'sul_sharazoor', 'وارماوا (زەڕایەن)', 'Warmawa (Zarayen)', 35.2917, 45.7419, ['وارماوا', 'زەڕایەن', 'Warmawa', 'Zarayen']),

  q('sul_darbandikhan', 'sulaymaniyah', 'دەربەندیخان', 'Darbandikhan', 35.1114, 45.6897, ['دەربەندیخان', 'دربندخان', 'Darbandikhan'], 0.05),
  n('sul_bawakhoshin', 'sulaymaniyah', 'sul_darbandikhan', 'باوەخۆشێن', 'Bawakhoshin', 35.0392, 45.6611, ['باوەخۆشێن', 'باوەخوشێن', 'Bawakhoshin']),

  q('sul_qaradagh', 'sulaymaniyah', 'قەرەداغ', 'Qaradagh', 35.3086, 45.3944, ['قەرەداغ', 'قرةداغ', 'Qaradagh'], 0.048),
  n('sul_sewsenan', 'sulaymaniyah', 'sul_qaradagh', 'سێوسێنان', 'Sewsenan', 35.2528, 45.4586, ['سێوسێنان', 'سيوسينان', 'Sewsenan']),

  q('sul_halabja', 'sulaymaniyah', 'هەڵەبجە', 'Halabja', 35.1778, 45.9861, ['هەڵەبجە', 'حلبجة', 'Halabja', 'Helebce']),
  n('sul_khurmal', 'sulaymaniyah', 'sul_halabja', 'خورماڵ', 'Khurmal', 35.2914, 46.0289, ['خورماڵ', 'خورمال', 'Khurmal']),
  n('sul_biyara', 'sulaymaniyah', 'sul_halabja', 'بیارە و تەوێڵە (هەورامان)', 'Biyara & Tawela (Hawraman)', 35.2225, 46.1208, ['بیارە', 'تەوێڵە', 'هەورامان', 'Biyara', 'Tawela', 'Hawraman'], 0.036),
  n('sul_sirwan', 'sulaymaniyah', 'sul_halabja', 'سیروان', 'Sirwan', 35.2472, 45.8878, ['سیروان', 'Sirwan']),
  n('sul_bamo', 'sulaymaniyah', 'sul_halabja', 'بەمۆ (گڵێجاڵ)', 'Bamo', 35.0258, 45.8758, ['بەمۆ', 'بمو', 'گڵێجاڵ', 'Bamo']),

  // =========================================================================
  // 4. پارێزگای کەرکووک (Kirkuk) — ٤ قەزا و هەموو ناحیەکان
  // =========================================================================
  q('kirkuk_center', 'kirkuk', 'ناوەندی کەرکووک', 'Kirkuk Center', 35.4681, 44.3922, ['کەرکووک', 'کەرکوک', 'كركوك', 'Kirkuk', 'Kerkûk', 'قەڵای کەرکووک']),
  n('kirkuk_qarahajir', 'kirkuk', 'kirkuk_center', 'قەرەهەنجیر', 'Qara Hanjir', 35.5125, 44.6111, ['قەرەهەنجیر', 'قرة هنجير', 'Qara Hanjir'], 0.034),
  n('kirkuk_laylan', 'kirkuk', 'kirkuk_center', 'لەیلان', 'Laylan', 35.3319, 44.5244, ['لەیلان', 'ليلان', 'Laylan'], 0.034),
  n('kirkuk_shwan', 'kirkuk', 'kirkuk_center', 'شوان', 'Shwan', 35.6611, 44.5394, ['شوان', 'شوانە', 'Shwan'], 0.036),
  n('kirkuk_yaghchi', 'kirkuk', 'kirkuk_center', 'یاخچی', 'Yaychi', 35.4306, 44.2053, ['یاخچی', 'يايجي', 'Yaychi']),
  n('kirkuk_taza', 'kirkuk', 'kirkuk_center', 'تازە خورماتوو', 'Taza Khurmatu', 35.3008, 44.3314, ['تازە', 'تازە خورماتوو', 'تازة خورماتو', 'Taza Khurmatu']),
  n('kirkuk_multaqa', 'kirkuk', 'kirkuk_center', 'مولتەقا (کەرکووک)', 'Multaqa', 35.4189, 44.0842, ['مولتەقا', 'الملتقى', 'Multaqa']),

  q('kirkuk_dibis', 'kirkuk', 'دووبز', 'Dibis', 35.6761, 44.0725, ['دووبز', 'الدبس', 'Dibis'], 0.048),
  n('kirkuk_prde', 'kirkuk', 'kirkuk_dibis', 'پردێ (ئاڵتوون کۆپری)', 'Prde (Altun Kupri)', 35.7583, 44.1422, ['پردێ', 'ئاڵتوون کۆپری', 'ئالتون کۆپری', 'ألتون كوبري', 'Altun Kupri', 'Prde'], 0.034),
  n('kirkuk_sargaran_kirkuk', 'kirkuk', 'kirkuk_dibis', 'سەرگەڕان', 'Sargaran', 35.6119, 43.8542, ['سەرگەڕان', 'سركران', 'Sargaran']),

  q('kirkuk_daquq', 'kirkuk', 'داقووق', 'Daquq', 35.1344, 44.4481, ['داقووق', 'داقوق', 'Daquq'], 0.05),
  n('kirkuk_rashad', 'kirkuk', 'kirkuk_daquq', 'ڕەشاد', 'Al-Rashad', 35.0914, 44.1444, ['ڕەشاد', 'الرشاد', 'Rashad']),

  q('kirkuk_hawija', 'kirkuk', 'حەویجە', 'Hawija', 35.3247, 43.7706, ['حەویجە', 'الحويجة', 'Hawija']),
  n('kirkuk_zab', 'kirkuk', 'kirkuk_hawija', 'زاب', 'Al-Zab', 35.2581, 43.4422, ['زاب', 'الزاب', 'Al-Zab']),
  n('kirkuk_riyad', 'kirkuk', 'kirkuk_hawija', 'ڕیاز', 'Al-Riyadh', 35.2764, 43.9169, ['ڕیاز', 'الرياض', 'Riyadh']),
  n('kirkuk_abbasi', 'kirkuk', 'kirkuk_hawija', 'عەباسی', 'Al-Abbasi', 35.3358, 43.6219, ['عەباسی', 'العباسي', 'Abbasi']),

  // =========================================================================
  // 5. گەرمیان، خانەقین، مەندەلی، دووزخورماتوو، بەدرە و جەسان
  // =========================================================================
  q('garmian_kalar', 'garmian_diyala', 'کەلار', 'Kalar', 34.6289, 45.3211, ['کەلار', 'کلار', 'گەرمیان', 'Kalar', 'Garmian']),
  n('garmian_rizgari', 'garmian_diyala', 'garmian_kalar', 'ڕزگاری (سموود)', 'Rizgari (Smud)', 34.6775, 45.2806, ['ڕزگاری', 'سموود', 'صمود', 'Rizgari']),
  n('garmian_pebaz', 'garmian_diyala', 'garmian_kalar', 'پێباز (باوەنوور)', 'Pebaz (Bawanoor)', 34.8128, 45.5419, ['پێباز', 'باوەنوور', 'Pebaz', 'Bawanoor']),
  n('garmian_shekh_tawil', 'garmian_diyala', 'garmian_kalar', 'شێخ تەویل', 'Sheikh Tawil', 34.7867, 45.6708, ['شێخ تەویل', 'شيخ طويل', 'Sheikh Tawil']),

  q('garmian_kifri', 'garmian_diyala', 'کفری', 'Kifri', 34.6897, 44.9614, ['کفری', 'Kifri', 'Kifrî']),
  n('garmian_kokz', 'garmian_diyala', 'garmian_kifri', 'کۆکس', 'Koks', 34.6025, 45.0608, ['کۆکس', 'كوكس', 'Koks']),
  n('garmian_sarqala', 'garmian_diyala', 'garmian_kifri', 'سەرقەڵا', 'Sarqala', 34.7492, 45.1408, ['سەرقەڵا', 'سرقلا', 'Sarqala']),
  n('garmian_awashpi', 'garmian_diyala', 'garmian_kifri', 'ئاوەسپی', 'Awaspi', 34.8358, 45.0631, ['ئاوەسپی', 'آوسبي', 'Awaspi']),
  n('garmian_nawjul', 'garmian_diyala', 'garmian_kifri', 'نەوجوول', 'Nawjul', 34.8556, 44.8961, ['نەوجوول', 'نوجول', 'Nawjul']),

  q('garmian_khanaqin', 'garmian_diyala', 'خانەقین', 'Khanaqin', 34.3492, 45.3906, ['خانەقین', 'خانقين', 'Khanaqin', 'Xanaqeen'], 0.055),
  n('garmian_jalawla', 'garmian_diyala', 'garmian_khanaqin', 'جەلەولا (قەرەغان)', 'Jalawla', 34.2747, 45.1619, ['جەلەولا', 'جلولاء', 'قەرەغان', 'Jalawla'], 0.035),
  n('garmian_saadiya', 'garmian_diyala', 'garmian_khanaqin', 'سەعدیە', 'Saadiya', 34.1856, 45.1258, ['سەعدیە', 'السعدية', 'Saadiya'], 0.034),
  n('garmian_qoratu', 'garmian_diyala', 'garmian_khanaqin', 'قۆڕەتوو', 'Qoratu', 34.5736, 45.4958, ['قۆڕەتوو', 'قورەتو', 'قورتو', 'Qoratu']),
  n('garmian_qaratapa', 'garmian_diyala', 'garmian_khanaqin', 'قەرەتەپە', 'Qaratapa', 34.4325, 44.9169, ['قەرەتەپە', 'قره تبه', 'Qaratapa']),
  n('garmian_maydan', 'garmian_diyala', 'garmian_khanaqin', 'مەیدان', 'Maydan', 34.9369, 45.6119, ['مەیدان', 'ميدان', 'Maydan']),
  n('garmian_gulala_sub', 'garmian_diyala', 'garmian_khanaqin', 'باوەمەحموود و ئەڵوەند', 'Alwand', 34.3264, 45.4425, ['ئەڵوەند', 'باوەمەحموود', 'Alwand']),

  q('garmian_mandali', 'garmian_diyala', 'مەندەلی', 'Mandali', 33.7486, 45.5542, ['مەندەلی', 'مندلي', 'Mandali'], 0.05),
  n('garmian_qazaniya', 'garmian_diyala', 'garmian_mandali', 'قەزانیە', 'Qazaniya', 33.6625, 45.5247, ['قەزانیە', 'قزانية', 'Qazaniya']),
  n('garmian_baladruz', 'garmian_diyala', 'garmian_mandali', 'بەلەدڕووز', 'Balad Ruz', 33.6942, 45.0772, ['بەلەدڕووز', 'بلدروز', 'Balad Ruz']),

  q('garmian_tuz', 'garmian_diyala', 'دووزخورماتوو', 'Tuz Khurmatu', 34.8881, 44.6325, ['خورماتوو', 'دووزخورماتوو', 'طوزخورماتو', 'Tuz Khurmatu', 'Tooz']),
  n('garmian_sulaiman_beg', 'garmian_diyala', 'garmian_tuz', 'سلێمان بەگ', 'Sulaiman Beg', 34.8258, 44.6792, ['سلێمان بەگ', 'سليمان بيك', 'Sulaiman Beg']),
  n('garmian_amerli', 'garmian_diyala', 'garmian_tuz', 'ئامرلی', 'Amerli', 34.7258, 44.5881, ['ئامرلی', 'آمرلي', 'Amerli']),

  q('garmian_badra', 'garmian_diyala', 'بەدرە و جەسان', 'Badra & Jassan', 33.1169, 45.9325, ['بەدرە', 'جەسان', 'زرباتیە', 'بدرة', 'Badra', 'Jassan'], 0.055),
  n('garmian_jassan', 'garmian_diyala', 'garmian_badra', 'جەسان', 'Jassan', 32.9125, 45.9308, ['جەسان', 'جصان', 'Jassan']),
  n('garmian_zurbatiya', 'garmian_diyala', 'garmian_badra', 'زرباتیە', 'Zurbatiya', 33.1333, 46.0417, ['زرباتیە', 'زرباطية', 'Zurbatiya']),

  // =========================================================================
  // 6. مووسڵ، شنگال و دەشتی نەینەوا (Sinjar & Nineveh Plains)
  // =========================================================================
  q('nineveh_mosul', 'sinjar_nineveh', 'مووسڵ (ناوەند)', 'Mosul Center', 36.3489, 43.1577, ['مووسڵ', 'موسڵ', 'الموصل', 'Mosul', 'Musill'], 0.055),

  q('nineveh_sinjar', 'sinjar_nineveh', 'شنگال', 'Sinjar (Shingal)', 36.3208, 41.8764, ['شنگال', 'سنجار', 'Sinjar', 'Şingal'], 0.055),
  n('nineveh_snuny', 'sinjar_nineveh', 'nineveh_sinjar', 'سنوونێ', 'Snuny', 36.4536, 41.8944, ['سنوونێ', 'سنوني', 'Snuny', 'Sinune'], 0.036),
  n('nineveh_khana_sor', 'sinjar_nineveh', 'nineveh_sinjar', 'خانەسۆر', 'Khana Sor', 36.4692, 41.7864, ['خانەسۆر', 'خانصور', 'Khana Sor', 'Xanesor']),
  n('nineveh_qairawan', 'sinjar_nineveh', 'nineveh_sinjar', 'قەیرەوان (بلێج)', 'Qairawan', 36.1708, 41.9111, ['قەیرەوان', 'بلێج', 'القيروان', 'Qairawan']),
  n('nineveh_qahtaniya_sinjar', 'sinjar_nineveh', 'nineveh_sinjar', 'قەحتانیە (تل عوزێر)', 'Qahtaniya (Til Ezer)', 36.1778, 41.7169, ['قەحتانیە', 'تل عوزێر', 'القحطانية', 'Qahtaniya', 'Til Ezer']),

  q('nineveh_tel_keif', 'sinjar_nineveh', 'تەلکێف (ئەلقۆش)', 'Tel Keif & Alqosh', 36.4914, 43.1206, ['تەلکێف', 'تلكيف', 'Tel Keif']),
  n('nineveh_alqosh', 'sinjar_nineveh', 'nineveh_tel_keif', 'ئەلقۆش', 'Alqosh', 36.7358, 43.0958, ['ئەلقۆش', 'ألقوش', 'Alqosh']),
  n('nineveh_faida_nineveh', 'sinjar_nineveh', 'nineveh_tel_keif', 'وانکێ', 'Wanke', 36.5208, 42.8258, ['وانکێ', 'وانكي', 'Wanke']),

  q('nineveh_hamdaniya', 'sinjar_nineveh', 'حەمدانیە (قەرەقۆش)', 'Al-Hamdaniya (Qaraqosh)', 36.2708, 43.3775, ['حەمدانیە', 'قەرەقۆش', 'الحمدانية', 'Hamdaniya', 'Qaraqosh'], 0.05),
  n('nineveh_bashiqa', 'sinjar_nineveh', 'nineveh_hamdaniya', 'بەعشیقە', 'Bashiqa', 36.4531, 43.3469, ['بەعشیقە', 'بعشيقة', 'Bashiqa'], 0.034),
  n('nineveh_bartella', 'sinjar_nineveh', 'nineveh_hamdaniya', 'بەرتڵە', 'Bartella', 36.3519, 43.3814, ['بەرتڵە', 'برطلة', 'Bartella']),
  n('nineveh_nimrud', 'sinjar_nineveh', 'nineveh_hamdaniya', 'نەمروود (کەلخو)', 'Nimrud', 36.0983, 43.3289, ['نەمروود', 'النمرود', 'Nimrud']),

  q('nineveh_tal_afar', 'sinjar_nineveh', 'تەلعەفەر', 'Tal Afar', 36.3742, 42.4489, ['تەلعەفەر', 'تلعفر', 'Tal Afar']),
  n('nineveh_zummar', 'sinjar_nineveh', 'nineveh_tal_afar', 'زومار', 'Zummar', 36.6572, 42.6075, ['زومار', 'زمار', 'Zummar'], 0.038),
  n('nineveh_rabia', 'sinjar_nineveh', 'nineveh_tal_afar', 'ڕەبیعە', 'Rabia', 36.8119, 42.1044, ['ڕەبیعە', 'ربيعة', 'Rabia']),
  n('nineveh_ayadiya', 'sinjar_nineveh', 'nineveh_tal_afar', 'ئەیادیە', 'Ayadiya', 36.4847, 42.4219, ['ئەیادیە', 'العياضية', 'Ayadiya']),

  q('nineveh_baaj', 'sinjar_nineveh', 'بەعاج', 'Al-Baaj', 36.0408, 41.7161, ['بەعاج', 'البعاج', 'Baaj']),
];
