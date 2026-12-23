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
  radiusDeg = 0.034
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
 * ڕۆژهەڵاتی کوردستان (East Kurdistan / Rojhelat)
 * هەموو شارستان (قەزا) و بەخش (ناحیە)کانی:
 * ورمێ، سنە، کرماشان، ئیلام، لوڕستان، هەمەدان، چوارمەحاڵ و بەختیاری، دێزفوول و باکووری خووزستان
 */
export const EAST_KURDISTAN_DISTRICTS: KurdishDistrictItem[] = [
  // =========================================================================
  // 1. پارێزگای ورمێ (Urmia / West Azerbaijan) — provinceId: 'urmia'
  // =========================================================================
  q('urmia_center', 'urmia', 'ورمێ (ئورمیە)', 'Urmia (Urmiye)', 37.5527, 45.0761, ['ورمێ', 'ئورمیە', 'ارومیه', 'Urmia', 'Urmiye', 'دمدم'], 0.058),
  n('urmia_silvana', 'urmia', 'urmia_center', 'سیلڤانا', 'Silvana', 37.4203, 44.8558, ['سیلڤانا', 'سیلوانا', 'Silvana']),
  n('urmia_somay_bradost', 'urmia', 'urmia_center', 'سۆما و برادۆست', 'Somay & Bradost', 37.7564, 44.7144, ['سۆما', 'برادۆست', 'سروو', 'صومای برادوست', 'Somay', 'Bradost']),
  n('urmia_enzal', 'urmia', 'urmia_center', 'ئەنزەل (قۆشچی)', 'Anzal (Qushchi)', 37.9889, 45.0419, ['ئەنزەل', 'قۆشچی', 'انزل', 'قوشچی', 'Anzal', 'Qushchi']),
  n('urmia_nazlu', 'urmia', 'urmia_center', 'نازڵوو', 'Nazlu', 37.6589, 45.0194, ['نازڵوو', 'نازلو', 'Nazlu']),

  q('mahabad_center', 'urmia', 'مەهاباد (سابڵاخ)', 'Mahabad', 36.7631, 45.7222, ['مەهاباد', 'مهاباد', 'سابڵاخ', 'Mahabad', 'Mehabad'], 0.055),
  n('urmia_khalifan_mahabad', 'urmia', 'mahabad_center', 'خەلیفان (مەهاباد)', 'Khalifan (Mahabad)', 36.5067, 45.8058, ['خەلیفان', 'خلیفان', 'Khalifan']),

  q('west_az_bokan', 'urmia', 'بۆکان', 'Bokan', 36.5211, 46.2089, ['بۆکان', 'بوکان', 'Bokan', 'Bukan']),
  n('urmia_simineh', 'urmia', 'west_az_bokan', 'سیمینە (قەرەمووسالیان)', 'Simineh', 36.6836, 46.1539, ['سیمینە', 'قەرەمووسالیان', 'سیمینه', 'Simineh']),

  q('west_az_sardasht', 'urmia', 'سەردەشت', 'Sardasht', 36.1553, 45.4789, ['سەردەشت', 'سردشت', 'Sardasht'], 0.05),
  n('urmia_rabet', 'urmia', 'west_az_sardasht', 'ڕەبەت', 'Rabet', 36.2244, 45.5419, ['ڕەبەت', 'ربط', 'Rabet', 'Rabat']),
  n('urmia_vazina', 'urmia', 'west_az_sardasht', 'وەزینە (میراوا)', 'Wazina (Mirabad)', 36.4167, 45.3833, ['وەزینە', 'میراوا', 'وزینه', 'میرآباد', 'Wazina', 'Mirabad']),

  q('west_az_piranshahr', 'urmia', 'پیرانشار (خانێ)', 'Piranshahr (Khane)', 36.7011, 45.1419, ['پیرانشار', 'پیرانشهر', 'Piranshahr', 'خانێ'], 0.05),
  n('urmia_lajan', 'urmia', 'west_az_piranshahr', 'لاجان (گەردکەشانە)', 'Lajan (Gerd Kashaneh)', 36.8294, 45.2747, ['لاجان', 'گەردکەشانە', 'لاجان', 'Lajan']),

  q('west_az_shino', 'urmia', 'شنۆ', 'Oshnavieh (Shino)', 37.0394, 45.0981, ['شنۆ', 'اشنویه', 'Oshnavieh', 'Shino'], 0.048),
  n('urmia_nalus', 'urmia', 'west_az_shino', 'ناڵۆس', 'Nalus', 36.9889, 45.1389, ['ناڵۆس', 'نالوس', 'Nalus']),

  q('urmia_naqadeh', 'urmia', 'نەغەدە (سندووس)', 'Naqadeh (Sulduz)', 36.9553, 45.3881, ['نەغەدە', 'نقده', 'سندووس', 'Naqadeh', 'Sulduz']),
  n('urmia_mohammadyar', 'urmia', 'urmia_naqadeh', 'موحەممەدیار', 'Mohammadyar', 36.9681, 45.5244, ['موحەممەدیار', 'محمدیار', 'Mohammadyar']),

  q('urmia_salmas', 'urmia', 'سەڵماس (دیلەمقان)', 'Salmas', 38.1972, 44.7653, ['سەڵماس', 'سلماس', 'Salmas']),
  n('urmia_kuhsar', 'urmia', 'urmia_salmas', 'کوهسار (تازەشار)', 'Kuhsar', 38.1806, 44.5681, ['کوهسار', 'تازەشار', 'کوهسار', 'Kuhsar']),

  q('urmia_khoy', 'urmia', 'خۆی', 'Khoy', 38.5503, 44.9522, ['خۆی', 'خوی', 'Khoy']),
  n('urmia_qotur', 'urmia', 'urmia_khoy', 'قۆتوور', 'Qotur', 38.4814, 44.4169, ['قۆتوور', 'قطور', 'Qotur']),
  n('urmia_safaie', 'urmia', 'urmia_khoy', 'سەفاییە', 'Safaieh', 38.7586, 44.6347, ['سەفاییە', 'صفاییه', 'Safaieh']),

  q('urmia_maku', 'urmia', 'ماکۆ', 'Maku', 39.2953, 44.5131, ['ماکۆ', 'ماکو', 'Maku']),
  n('urmia_bazargan', 'urmia', 'urmia_maku', 'بازرگان', 'Bazargan', 39.3928, 44.3958, ['بازرگان', 'بازرگان', 'Bazargan']),

  q('urmia_chaldiran', 'urmia', 'چاڵدێران (سیەچەشمە)', 'Chaldoran', 39.0644, 44.3842, ['چاڵدێران', 'چالدران', 'سیەچەشمە', 'Chaldoran']),
  n('urmia_dashtak', 'urmia', 'urmia_chaldiran', 'دەشتەک (ئاواجیق)', 'Dashtak (Avajiq)', 39.2361, 44.2058, ['دەشتەک', 'ئاواجیق', 'آواجیق', 'Avajiq']),

  q('urmia_miandoab', 'urmia', 'میاندواو', 'Miandoab', 36.9694, 46.1028, ['میاندواو', 'میاندوآب', 'Miandoab']),
  q('urmia_shahindezh', 'urmia', 'سائینقەڵا (شاهیندێژ)', 'Shahindezh', 36.6789, 46.5669, ['سائینقەڵا', 'شاهیندێژ', 'شاهین دژ', 'Shahindezh']),
  q('urmia_takab', 'urmia', 'تیکاب', 'Takab', 36.4008, 47.1133, ['تیکاب', 'تکاب', 'Takab']),
  n('urmia_takht_soleyman', 'urmia', 'urmia_takab', 'تەختی سلێمان', 'Takht-e Soleyman', 36.6042, 47.2353, ['تەختی سلێمان', 'تخت سلیمان', 'Takht-e Soleyman']),
  q('urmia_shot', 'urmia', 'شۆت', 'Showt', 39.2192, 44.7606, ['شۆت', 'شوط', 'Showt']),
  q('urmia_poldasht', 'urmia', 'پۆلدەشت', 'Poldasht', 39.3478, 45.0694, ['پۆلدەشت', 'پلدشت', 'Poldasht']),
  q('urmia_chaypareh', 'urmia', 'چایپارە (قەرەزیائەدین)', 'Chaypareh', 38.8936, 45.0258, ['چایپارە', 'قەرەزیائەدین', 'چایپاره', 'Chaypareh']),

  // =========================================================================
  // 2. پارێزگای سنە / کوردستان (Sanandaj) — provinceId: 'sanandaj'
  // =========================================================================
  q('sine_center', 'sanandaj', 'سنە (ناوەند)', 'Sanandaj (Sine)', 35.3144, 46.9961, ['سنە', 'سنندج', 'Sanandaj', 'Sine'], 0.055),
  n('sine_kalatarzan', 'sanandaj', 'sine_center', 'کەڵاتەرزان (شوێشە)', 'Kalatarzan (Shuyesheh)', 35.3667, 46.6333, ['کەڵاتەرزان', 'شوێشە', 'کلاترزان', 'Kalatarzan']),
  n('sine_sirvan_sine', 'sanandaj', 'sine_center', 'سیروان (حوسەیناباد)', 'Sirvan (Hosseinabad)', 35.4833, 47.0667, ['حوسەیناباد', 'سیروان', 'Hosseinabad']),
  n('sine_hosseinabad', 'sanandaj', 'sine_center', 'سارال', 'Saral', 35.5889, 46.8458, ['سارال', 'Saral']),

  q('sine_saqqez', 'sanandaj', 'سەقز', 'Saqqez', 36.2464, 46.2736, ['سەقز', 'سقز', 'Saqqez', 'Seqiz'], 0.055),
  n('sine_ziwiyeh', 'sanandaj', 'sine_saqqez', 'زیویە (قەڵای زیویە)', 'Ziwiyeh', 36.2889, 46.6806, ['زیویە', 'قەڵای زیویە', 'زیویه', 'Ziwiyeh']),
  n('sine_sarshiv_saqqez', 'sanandaj', 'sine_saqqez', 'سەرشیو', 'Sarshiv', 36.0469, 46.2089, ['سەرشیو', 'سرشیو', 'Sarshiv']),
  n('sine_emam_saqqez', 'sanandaj', 'sine_saqqez', 'ئیمام (سەنتێ)', 'Emam (Saqqez)', 36.3361, 46.4169, ['ئیمام', 'سەنتێ', 'سنته', 'Emam']),

  q('sine_marivan', 'sanandaj', 'مەریوان (زرێبار)', 'Marivan', 35.5269, 46.1761, ['مەریوان', 'مریوان', 'Marivan', 'Merîwan']),
  n('sine_sarshiv_marivan', 'sanandaj', 'sine_marivan', 'سەرشیو (چەنارە)', 'Sarshiv (Marivan)', 35.6914, 46.2869, ['چەنارە', 'سەرشیو', 'Chenareh']),
  n('sine_khav_mirabad', 'sanandaj', 'sine_marivan', 'خاو و میراوا (کانی دینار)', 'Khav & Mirabad', 35.6056, 46.0714, ['خاو', 'میراوا', 'کانی دینار', 'خاو و میرآباد', 'Kani Dinar']),

  q('sine_baneh', 'sanandaj', 'بانە', 'Baneh', 35.9975, 45.8853, ['بانە', 'بانه', 'Baneh', 'Bane'], 0.05),
  n('sine_alut', 'sanandaj', 'sine_baneh', 'ئاڵووت (ئارمەردە)', 'Alut (Armardeh)', 35.9508, 45.8056, ['ئاڵووت', 'ئارمەردە', 'آرمرده', 'Armardeh']),
  n('sine_namshir', 'sanandaj', 'sine_baneh', 'نەمەشیر (کانی سوور)', 'Namshir (Kani Sur)', 36.0681, 45.7792, ['نەمەشیر', 'کانی سوور', 'نمەشیر', 'Kani Sur']),
  n('sine_nanur', 'sanandaj', 'sine_baneh', 'نەنوور (بوێن)', 'Nanur (Buin)', 35.9258, 46.0119, ['نەنوور', 'بوێن', 'بویین', 'Buin']),

  q('sine_kamyaran', 'sanandaj', 'کامیاران', 'Kamyaran', 34.7956, 46.9356, ['کامیاران', 'کامياران', 'Kamyaran'], 0.05),
  n('sine_muchesh', 'sanandaj', 'sine_kamyaran', 'موچەش', 'Muchesh', 35.0603, 47.1522, ['موچەش', 'موچش', 'Muchesh']),

  q('sine_divandarreh', 'sanandaj', 'دیواندەرە', 'Divandarreh', 35.9139, 47.0242, ['دیواندەرە', 'دیواندره', 'Divandarreh']),
  n('sine_karaftu', 'sanandaj', 'sine_divandarreh', 'کەرەفتوو', 'Karaftu', 36.2208, 46.8669, ['کەرەفتوو', 'کرفتو', 'Karaftu']),
  n('sine_saral_div', 'sanandaj', 'sine_divandarreh', 'سارال (هەزارکانیان)', 'Saral (Divandarreh)', 35.7208, 46.8614, ['هەزارکانیان', 'سارال', 'Hezar Kanian']),

  q('sine_bijar', 'sanandaj', 'بیجاڕ (گەڕووس)', 'Bijar (Garus)', 35.8669, 47.6008, ['بیجاڕ', 'بیجار', 'گەڕووس', 'Bijar']),
  n('sine_changalmas', 'sanandaj', 'sine_bijar', 'چەنگەڵماس', 'Changalmas', 35.7208, 47.5528, ['چەنگەڵماس', 'چنگ الماس', 'Changalmas']),
  n('sine_khorani', 'sanandaj', 'sine_bijar', 'خۆڕانی (باباڕەشانی)', 'Korani (Baba Rashani)', 35.6914, 47.8292, ['باباڕەشانی', 'کرانی', 'Korani']),

  q('sine_qorveh', 'sanandaj', 'قوروە', 'Qorveh', 35.1664, 47.8044, ['قوروە', 'قروه', 'Qorveh']),
  n('sine_serishabad', 'sanandaj', 'sine_qorveh', 'سریشاباد', 'Serishabad', 35.2528, 47.7681, ['سریشاباد', 'سریش آباد', 'Serishabad']),
  n('sine_chahardoli', 'sanandaj', 'sine_qorveh', 'چەرداوەڕۆ (دزەج)', 'Chahardoli', 34.9833, 47.8333, ['چەرداوەڕۆ', 'دزەج', 'چهاردولی', 'Chahardoli']),

  q('sine_dehgolan', 'sanandaj', 'دێولان (دێگولان)', 'Dehgolan', 35.2764, 47.4192, ['دێولان', 'دێگولان', 'دهگلان', 'Dehgolan']),
  n('sine_bolbanabad', 'sanandaj', 'sine_dehgolan', 'بڵبان ئاباد', 'Bolbanabad', 35.1342, 47.3194, ['بڵبان ئاباد', 'بلبان آباد', 'Bolbanabad']),

  q('sine_sarvabad', 'sanandaj', 'سەوڵاوا (سەرئاوا)', 'Sarvabad', 35.3133, 46.3669, ['سەوڵاوا', 'سروآباد', 'Sarvabad']),
  n('sine_hawraman_takht', 'sanandaj', 'sine_sarvabad', 'هەورامانی تەخت', 'Hawraman Takht', 35.2519, 46.2597, ['هەورامانی تەخت', 'اورامان تخت', 'هەورامان', 'Hawraman Takht'], 0.036),

  // =========================================================================
  // 3. پارێزگای کرماشان (Kermanshah) — هەموو ١٤ شارستان و بەخشە سەرەکییەکان
  // =========================================================================
  q('kermanshah_center', 'kermanshah', 'کرماشان (ناوەند)', 'Kermanshah Center', 34.3142, 47.065, ['کرماشان', 'کرمانشاه', 'Kermanshah', 'Kirmaşan', 'تاق وەسان', 'بێستوون'], 0.058),
  n('kermanshah_firuzabad', 'kermanshah', 'kermanshah_center', 'فیرۆزاباد (هەلەشی)', 'Firuzabad (Halashi)', 34.0419, 47.0289, ['فیرۆزاباد', 'هەلەشی', 'فیروزآباد', 'Halashi']),
  n('kermanshah_mahidasht', 'kermanshah', 'kermanshah_center', 'مایدەشت (ڕەبات)', 'Mahidasht', 34.2647, 46.8147, ['مایدەشت', 'ماهیدشت', 'Mahidasht']),
  n('kermanshah_kuzaran', 'kermanshah', 'kermanshah_center', 'کوزەران', 'Kuzaran', 34.4986, 46.5975, ['کوزەران', 'کوزران', 'Kuzaran']),

  q('kermanshah_paveh', 'kermanshah', 'پاوە (هەورامانی ڕۆژهەڵات)', 'Paveh', 35.0433, 46.3564, ['پاوە', 'پاوه', 'Paveh', 'Pawe'], 0.048),
  n('kermanshah_nowsowd', 'kermanshah', 'kermanshah_paveh', 'نەوسوود و نۆدشە', 'Nowsud & Nodsheh', 35.1619, 46.2089, ['نەوسوود', 'نۆدشە', 'نوسود', 'نودشه', 'Nowsud']),
  n('kermanshah_bainagan', 'kermanshah', 'kermanshah_paveh', 'باینگان', 'Bayangan', 34.9917, 46.2869, ['باینگان', 'Bayangan']),

  q('kermanshah_javanrud', 'kermanshah', 'جوانڕۆ', 'Javanrud', 34.8069, 46.4914, ['جوانڕۆ', 'جوانرود', 'Javanrud'], 0.048),
  n('kermanshah_kalashi', 'kermanshah', 'kermanshah_javanrud', 'کەڵاشی', 'Kalashi', 34.8942, 46.2981, ['کەڵاشی', 'کلاشی', 'Kalashi']),

  q('kermanshah_ravansar', 'kermanshah', 'ڕەوانسەر', 'Ravansar', 34.7153, 46.6525, ['ڕەوانسەر', 'روانسر', 'Ravansar']),
  n('kermanshah_shahu', 'kermanshah', 'kermanshah_ravansar', 'شاهۆ (مەنسوورئاغایی)', 'Shahu', 34.8286, 46.6636, ['شاهۆ', 'شاهو', 'Shahu']),

  q('kermanshah_salas', 'kermanshah', 'سەلاس و باوەجانی (تازاوا)', 'Salas-e Babajani', 34.7422, 46.1783, ['سەلاس و باوەجانی', 'تازاوا', 'ثلاث باباجانی', 'Salas-e Babajani']),
  n('kermanshah_ezgeleh', 'kermanshah', 'kermanshah_salas', 'ئەزگڵە', 'Ezgeleh', 34.8358, 45.8442, ['ئەزگڵە', 'ازگله', 'Ezgeleh']),

  q('kermanshah_qasr_shirin', 'kermanshah', 'قەسری شیرین', 'Qasr-e Shirin', 34.5156, 45.5792, ['قەسری شیرین', 'قصرشیرین', 'Qasr-e Shirin']),
  n('kermanshah_sumar', 'kermanshah', 'kermanshah_qasr_shirin', 'سوومار', 'Sumar', 33.8842, 45.6431, ['سوومار', 'سومار', 'Sumar']),

  q('kermanshah_sarpole_zahab', 'kermanshah', 'سەرپێڵی زەهاو', 'Sarpol-e Zahab', 34.4608, 45.8644, ['سەرپێڵی زەهاو', 'سرپل ذهاب', 'Sarpol-e Zahab']),
  n('kermanshah_qaleh_shahin', 'kermanshah', 'kermanshah_sarpole_zahab', 'قەڵای شاهین', 'Qaleh Shahin', 34.4058, 45.9772, ['قەڵای شاهین', 'قلعه شاهین', 'Qaleh Shahin']),

  q('kermanshah_gilan_gharb', 'kermanshah', 'گێڵانغەرب (گیەڵان)', 'Gilan-e Gharb', 34.1422, 45.9203, ['گێڵانغەرب', 'گیەڵان', 'گیلانغرب', 'Gilan-e Gharb']),
  n('kermanshah_gawar', 'kermanshah', 'kermanshah_gilan_gharb', 'گەوارە (گۆوار)', 'Govar', 34.1494, 46.1917, ['گەوارە', 'گوار', 'Govar']),

  q('kermanshah_islamabad', 'kermanshah', 'شاباد (ئیسلام ئابادی غەرب)', 'Eslamabad-e Gharb', 34.1094, 46.5275, ['شاباد', 'ئیسلام ئاباد', 'اسلام آباد غرب', 'Eslamabad-e Gharb']),
  n('kermanshah_homeyl', 'kermanshah', 'kermanshah_islamabad', 'حومەیل', 'Homeyl', 33.9436, 46.7747, ['حومەیل', 'حمیل', 'Homeyl']),

  q('kermanshah_dalahu', 'kermanshah', 'داڵاهۆ (کرند)', 'Dalahu (Kerend)', 34.2839, 46.2442, ['داڵاهۆ', 'کرند', 'دالاهو', 'Dalahu', 'Kerend']),
  n('kermanshah_gahvareh', 'kermanshah', 'kermanshah_dalahu', 'گەوارە (داڵاهۆ)', 'Gahvareh', 34.3444, 46.4169, ['گەوارە', 'گهواره', 'Gahvareh']),

  q('kermanshah_sahneh', 'kermanshah', 'سەحنە', 'Sahneh', 34.4814, 47.6908, ['سەحنە', 'صحنه', 'Sahneh']),
  n('kermanshah_dinavar', 'kermanshah', 'kermanshah_sahneh', 'دینەوەر', 'Dinavar', 34.5819, 47.4194, ['دینەوەر', 'دینور', 'Dinavar']),

  q('kermanshah_kangavar', 'kermanshah', 'کەنگاوەر', 'Kangavar', 34.5042, 47.9653, ['کەنگاوەر', 'کنگاور', 'Kangavar']),
  q('kermanshah_sonqor', 'kermanshah', 'سونقوڕ (کلیایی)', 'Sonqor', 34.7836, 47.6003, ['سونقوڕ', 'کلیایی', 'سنقر', 'Sonqor']),
  q('kermanshah_harsin', 'kermanshah', 'هەرسین', 'Harsin', 34.2722, 47.5861, ['هەرسین', 'هرسین', 'Harsin']),
  n('kermanshah_bistun', 'kermanshah', 'kermanshah_harsin', 'بێستوون', 'Bisotun', 34.3917, 47.4342, ['بێستوون', 'بیستون', 'Bisotun', 'Behistun']),

  // =========================================================================
  // 4. پارێزگای ئیلام (Ilam) — هەموو ١٢ شارستان و بەخشە سەرەکییەکان
  // =========================================================================
  q('ilam_center', 'ilam', 'ئیلام (ناوەند)', 'Ilam Center', 33.6374, 46.4227, ['ئیلام', 'ایلام', 'Ilam', 'Elam', 'Îlam']),
  n('ilam_chavar', 'ilam', 'ilam_center', 'چەوار', 'Chavar', 33.6942, 46.2908, ['چەوار', 'چوار', 'Chavar']),
  q('ilam_dehloran', 'ilam', 'دەهلۆڕان', 'Dehloran', 32.6942, 47.2678, ['دەهلۆڕان', 'دهلران', 'Dehloran']),
  n('ilam_musiyan', 'ilam', 'ilam_dehloran', 'موسیان', 'Musiyan', 32.5194, 47.3769, ['موسیان', 'موسیان', 'Musiyan']),
  n('ilam_zarinabad', 'ilam', 'ilam_dehloran', 'زەڕین ئاباد (پەهلە)', 'Pahleh', 33.0056, 46.8858, ['زەڕین ئاباد', 'پەهلە', 'زرین آباد', 'Pahleh']),
  q('ilam_mehran', 'ilam', 'مێهران', 'Mehran', 33.1222, 46.1644, ['مێهران', 'مهران', 'Mehran']),
  n('ilam_salehabad', 'ilam', 'ilam_mehran', 'ساڵح ئاباد', 'Salehabad', 33.4694, 46.1858, ['ساڵح ئاباد', 'صالح آباد', 'Salehabad']),
  q('ilam_eyvan', 'ilam', 'ئەیوان', 'Eyvan', 33.8272, 46.3097, ['ئەیوان', 'ایوان', 'Eyvan']),
  n('ilam_zarneh', 'ilam', 'ilam_eyvan', 'زەڕنە', 'Zarneh', 33.9044, 46.2242, ['زەڕنە', 'زرنه', 'Zarneh']),
  q('ilam_abdanan', 'ilam', 'ئابدانان', 'Abdanan', 32.9925, 47.4197, ['ئابدانان', 'آبدانان', 'Abdanan']),
  n('ilam_murmuri', 'ilam', 'ilam_abdanan', 'موورمووری', 'Murmuri', 32.7333, 47.6667, ['موورمووری', 'مورموری', 'Murmuri']),
  q('ilam_darreh_shahr', 'ilam', 'دەرەشار (سیمەرە)', 'Darreh Shahr', 33.1397, 47.3761, ['دەرەشار', 'دره شهر', 'Darreh Shahr']),
  n('ilam_majin', 'ilam', 'ilam_darreh_shahr', 'ماژین', 'Majin', 33.0169, 47.7689, ['ماژین', 'Majin']),
  q('ilam_chardavol', 'ilam', 'چەرداڤۆڵ (سەرابلە)', 'Chardavol (Sarableh)', 33.7667, 46.5664, ['چەرداڤۆڵ', 'سەرابلە', 'شیروان چەردەڤۆڵ', 'Chardavol', 'Sarableh']),
  n('ilam_zangavan', 'ilam', 'ilam_chardavol', 'زەنگەڤان (شەباب)', 'Zangavan (Shabab)', 33.8358, 46.6358, ['زەنگەڤان', 'شەباب', 'Shabab']),
  q('ilam_sirvan', 'ilam', 'سیروان (لوومار)', 'Sirvan (Lumar)', 33.5419, 46.8425, ['سیروان', 'لوومار', 'لومار', 'Lumar']),
  n('ilam_karezan', 'ilam', 'ilam_sirvan', 'کارەزان (سەراب کارەزان)', 'Karezan', 33.6689, 46.6958, ['کارەزان', 'Karezan']),
  q('ilam_malekshahi', 'ilam', 'مەلەکشاهی (ئەرکەواز)', 'Malekshahi', 33.3858, 46.5978, ['مەلەکشاهی', 'ئەرکەواز', 'ملکشاهی', 'Malekshahi']),
  n('ilam_gechi', 'ilam', 'ilam_malekshahi', 'گەچی (مێهر)', 'Gachi', 33.3208, 46.5258, ['گەچی', 'Gachi']),
  q('ilam_badreh', 'ilam', 'بەدرە (ئیلام)', 'Badreh (Ilam)', 33.3069, 47.0419, ['بەدرە', 'بدره', 'Badreh']),
  n('ilam_hendmini', 'ilam', 'ilam_badreh', 'هێندمینی (چەشمەشیرین)', 'Hendmini', 33.2419, 47.1858, ['هێندمینی', 'چەشمەشیرین', 'Hendmini']),
  q('ilam_holeylan', 'ilam', 'هولەیلان (تۆحید)', 'Holeylan', 33.7333, 47.1167, ['هولەیلان', 'هلیلان', 'Holeylan']),

  // =========================================================================
  // 5. پارێزگای لوڕستان (Lorestan) — هەموو ١١ شارستان
  // =========================================================================
  q('lorestan_khorramabad', 'lorestan', 'خوڕەم ئاباد (خورەماوە)', 'Khorramabad', 33.4878, 48.3558, ['خوڕەم ئاباد', 'خورەماوە', 'خرم آباد', 'Khorramabad', 'Xuram Abad'], 0.058),
  n('lorestan_zagheh', 'lorestan', 'lorestan_khorramabad', 'زاغە', 'Zagheh', 33.4958, 48.7058, ['زاغە', 'زاغه', 'Zagheh']),
  n('lorestan_papi', 'lorestan', 'lorestan_khorramabad', 'پاپی (سەپیددەشت)', 'Papi (Sepiddasht)', 33.2189, 48.8858, ['پاپی', 'سەپیددەشت', 'سپیددشت', 'Sepiddasht']),
  n('lorestan_bayranvand', 'lorestan', 'lorestan_khorramabad', 'بەیرانوەند (سەراب چەنگایی)', 'Beyranvand', 33.6858, 48.5558, ['بەیرانوەند', 'بیرانوند', 'Beyranvand']),
  q('lorestan_borujerd', 'lorestan', 'بۆڕوجێرد', 'Borujerd', 33.8972, 48.7517, ['بۆڕوجێرد', 'بروجرد', 'Borujerd']),
  n('lorestan_oshtorinan', 'lorestan', 'lorestan_borujerd', 'ئۆشتۆرینان', 'Oshtorinan', 34.0089, 48.6419, ['ئۆشتۆرینان', 'اشترینان', 'Oshtorinan']),
  q('lorestan_dorud', 'lorestan', 'دووروود', 'Dorud', 33.4933, 49.075, ['دووروود', 'دورود', 'Dorud']),
  n('lorestan_silakhor', 'lorestan', 'lorestan_dorud', 'سیلاخۆر (چالانچۆڵان)', 'Silakhor', 33.6589, 48.9169, ['سیلاخۆر', 'سیلاخور', 'Silakhor']),
  q('lorestan_aligudarz', 'lorestan', 'ئەلیگودەرز', 'Aligudarz', 33.4006, 49.6947, ['ئەلیگودەرز', 'الیگودرز', 'Aligudarz']),
  n('lorestan_zaz_mahru', 'lorestan', 'lorestan_aligudarz', 'زەز و ماهروو', 'Zaz & Mahru', 33.2589, 49.3169, ['زەز و ماهروو', 'شول آباد', 'Shulabad']),
  q('lorestan_azna', 'lorestan', 'ئەزنا', 'Azna', 33.4539, 49.4556, ['ئەزنا', 'ازنا', 'Azna']),
  n('lorestan_japelaq', 'lorestan', 'lorestan_azna', 'جاپەڵەق (موئمن ئاباد)', 'Japelaq', 33.5919, 49.5169, ['جاپەڵەق', 'جاپلق', 'Japelaq']),
  q('lorestan_kuhdasht', 'lorestan', 'کۆیەشت (کووهدەشت)', 'Kuhdasht', 33.535, 47.6061, ['کۆیەشت', 'کووهدەشت', 'کوهدشت', 'Kuhdasht']),
  n('lorestan_darb_gonbad', 'lorestan', 'lorestan_kuhdasht', 'دەرب گۆنبەد', 'Darb-e Gonbad', 33.6989, 47.3458, ['دەرب گۆنبەد', 'درب گنبد', 'Darb-e Gonbad']),
  n('lorestan_kunani', 'lorestan', 'lorestan_kuhdasht', 'کوونانی', 'Kunani', 33.4358, 47.4689, ['کوونانی', 'کونانی', 'Kunani']),
  q('lorestan_nurabad', 'lorestan', 'دڵفان (نوورئاباد)', 'Delfan (Nurabad)', 34.0734, 47.9725, ['دڵفان', 'نوورئاباد', 'نورآباد', 'Delfan', 'Nurabad']),
  n('lorestan_kakavand', 'lorestan', 'lorestan_nurabad', 'کاکاوەند (هەفت چەشمە)', 'Kakavand', 34.0958, 47.6689, ['کاکاوەند', 'کاکاوند', 'Kakavand']),
  q('lorestan_aleshtar', 'lorestan', 'سلسلە (ئەلشتر)', 'Selseleh (Aleshtar)', 33.8631, 48.2617, ['ئەلشتر', 'سلسلە', 'الشتر', 'Aleshtar']),
  n('lorestan_firuzabad_lor', 'lorestan', 'lorestan_aleshtar', 'فیرووزئاباد (لوڕستان)', 'Firuzabad (Lorestan)', 33.9089, 48.1058, ['فیرووزئاباد', 'فیروزآباد', 'Firuzabad']),
  q('lorestan_poldokhtar', 'lorestan', 'پۆلدوختەر', 'Pol-e Dokhtar', 33.1536, 47.7136, ['پۆلدوختەر', 'پلدختر', 'Pol-e Dokhtar']),
  n('lorestan_mamulan', 'lorestan', 'lorestan_poldokhtar', 'مەعموولان', 'Mamulan', 33.3819, 47.9619, ['مەعموولان', 'معمولان', 'Mamulan']),
  q('lorestan_chegeni', 'lorestan', 'چەگینی (سەراب دەورە)', 'Chegeni', 33.5419, 48.0333, ['چەگینی', 'سراب دوره', 'Chegeni']),
  q('lorestan_rumeshkan', 'lorestan', 'ڕوومیشکان', 'Rumeshkan', 33.2858, 47.5528, ['ڕوومیشکان', 'رومشکان', 'Rumeshkan']),

  // =========================================================================
  // 6. پارێزگای هەمەدان (Hamedan) — هەموو ١٠ شارستان
  // =========================================================================
  q('hamedan_center', 'hamedan', 'هەمەدان (ئەکباتانا)', 'Hamadan Center', 34.7983, 48.5146, ['هەمەدان', 'همدان', 'ئەکباتانا', 'Hamadan', 'Hamedan'], 0.055),
  n('hamedan_qahavand', 'hamedan', 'hamedan_center', 'قەهاوەند (شەرا)', 'Qahavand (Shara)', 34.8619, 48.9958, ['قەهاوەند', 'قهاوند', 'Qahavand']),
  q('hamedan_asadabad', 'hamedan', 'ئەسەدئاباد', 'Asadabad', 34.7825, 48.1186, ['ئەسەدئاباد', 'اسدآباد', 'Asadabad']),
  n('hamedan_pirsalman', 'hamedan', 'hamedan_asadabad', 'پیرسەلمان (ئاجین)', 'Pir Salman (Ajin)', 34.7458, 47.9219, ['ئاجین', 'پیرسەلمان', 'آجین', 'Ajin']),
  q('hamedan_nahavand', 'hamedan', 'نەهاوەند', 'Nahavand', 34.1886, 48.3769, ['نەهاوەند', 'نهاوند', 'Nahavand']),
  n('hamedan_gayan', 'hamedan', 'hamedan_nahavand', 'گیان', 'Giyan', 34.1789, 48.2419, ['گیان', 'Giyan']),
  n('hamedan_khezel', 'hamedan', 'hamedan_nahavand', 'خەزەل (فیرۆزان)', 'Khezel (Firuzan)', 34.3458, 48.1158, ['خەزەل', 'فیرۆزان', 'فیروزان', 'Firuzan']),
  q('hamedan_tuyserkan', 'hamedan', 'تووسرکان', 'Tuyserkan', 34.5481, 48.4467, ['تووسرکان', 'تویسرکان', 'Tuyserkan']),
  n('hamedan_qolqolrud', 'hamedan', 'hamedan_tuyserkan', 'قەڵقەڵڕوود (فەرەسفەج)', 'Qolqolrud', 34.5169, 48.2689, ['فەرەسفەج', 'قلقل رود', 'Qolqolrud']),
  q('hamedan_malayer', 'hamedan', 'مەلایێر', 'Malayer', 34.2969, 48.8236, ['مەلایێر', 'ملایر', 'Malayer']),
  n('hamedan_samen', 'hamedan', 'hamedan_malayer', 'سامەن', 'Samen', 34.2169, 48.7058, ['سامەن', 'سامن', 'Samen']),
  q('hamedan_bahar', 'hamedan', 'بەهار', 'Bahar', 34.9072, 48.4414, ['بەهار', 'بهار', 'Bahar']),
  n('hamedan_lalejin', 'hamedan', 'hamedan_bahar', 'لالەجین', 'Lalejin', 34.9719, 48.4758, ['لالەجین', 'لالجین', 'Lalejin']),
  q('hamedan_kabudarahang', 'hamedan', 'کەبوودەرئاهەنگ', 'Kabudarahang', 35.2083, 48.7239, ['کەبوودەرئاهەنگ', 'کبودرآهنگ', 'Kabudarahang']),
  q('hamedan_razan', 'hamedan', 'ڕەزەن', 'Razan', 35.3881, 49.0339, ['ڕەزەن', 'رزن', 'Razan']),
  q('hamedan_famenin', 'hamedan', 'فامنین', 'Famenin', 35.1189, 48.9722, ['فامنین', 'فامنین', 'Famenin']),
  q('hamedan_dargazin', 'hamedan', 'دەرگەزین', 'Dargazin', 35.3719, 49.0769, ['دەرگەزین', 'درگزین', 'Dargazin']),

  // =========================================================================
  // 7. پارێزگای چوارمەحاڵ و بەختیاری (Chaharmahal) — هەموو شارستانەکان
  // =========================================================================
  q('chaharmahal_center', 'chaharmahal', 'شەهریکورد', 'Shahrekord', 32.3256, 50.8644, ['شەهریکورد', 'شهرکرد', 'Shahrekord', 'Shehri Kurd']),
  q('chaharmahal_borujen', 'chaharmahal', 'بۆرووجن', 'Borujen', 31.9656, 51.2875, ['بۆرووجن', 'بروجن', 'Borujen']),
  q('chaharmahal_farsan', 'chaharmahal', 'فارسان', 'Farsan', 32.2569, 50.5642, ['فارسان', 'فارسان', 'Farsan']),
  q('chaharmahal_kuhrang', 'chaharmahal', 'کوهرەنگ (چەلگەرد)', 'Kuhrang', 32.4567, 50.1208, ['کوهرەنگ', 'چەلگەرد', 'کوهرنگ', 'Kuhrang']),
  q('chaharmahal_ardal', 'chaharmahal', 'ئەردەل', 'Ardal', 31.9994, 50.6592, ['ئەردەل', 'اردل', 'Ardal']),
  q('chaharmahal_lordegan', 'chaharmahal', 'لۆردێگان', 'Lordegan', 31.5106, 50.8294, ['لۆردێگان', 'لردگان', 'Lordegan']),
  q('chaharmahal_kiar', 'chaharmahal', 'کیار (شەلەمزەر)', 'Kiar', 32.0469, 50.8169, ['کیار', 'شلمزار', 'Kiar']),
  q('chaharmahal_ben', 'chaharmahal', 'بن', 'Ben', 32.5425, 50.7436, ['بن', 'Ben']),
  q('chaharmahal_saman', 'chaharmahal', 'سامان', 'Saman', 32.4519, 50.9114, ['سامان', 'Saman']),
  q('chaharmahal_khanmirza', 'chaharmahal', 'خانمیرزا (ئاڵوونی)', 'Khanmirza', 31.5889, 51.0289, ['خانمیرزا', 'Khanmirza']),

  // =========================================================================
  // 8. دێزفوول و باکووری خووزستان (Dezful & N. Khuzestan)
  // =========================================================================
  q('khuzestan_dezful', 'izeh_khuzestan', 'دێزفوول', 'Dezful', 32.3814, 48.3989, ['دێزفوول', 'دزفول', 'Dezful']),
  q('khuzestan_andimeshk', 'izeh_khuzestan', 'ئەندیمشک', 'Andimeshk', 32.4508, 48.3533, ['ئەندیمشک', 'اندیمشک', 'Andimeshk']),
  q('khuzestan_shushtar', 'izeh_khuzestan', 'شوشتەر', 'Shushtar', 32.0456, 48.8567, ['شوشتەر', 'شوشتر', 'Shushtar']),
  q('khuzestan_shush', 'izeh_khuzestan', 'شووش (سووس)', 'Shush (Susa)', 32.1942, 48.2436, ['شووش', 'سووس', 'شوش', 'Shush', 'Susa']),
  q('khuzestan_masjed_soleyman', 'izeh_khuzestan', 'مەسجید سولەیمان', 'Masjed Soleyman', 31.9364, 49.3039, ['مەسجید سولەیمان', 'مسجدسلیمان', 'Masjed Soleyman']),
  q('khuzestan_izeh', 'izeh_khuzestan', 'ئیزە (ماڵمیر)', 'Izeh', 31.8342, 49.8669, ['ئیزە', 'ماڵمیر', 'ایذه', 'Izeh']),
  q('khuzestan_baghmalek', 'izeh_khuzestan', 'باغ مەلەک', 'Baghmalek', 31.5236, 49.8894, ['باغ مەلەک', 'باغملک', 'Baghmalek']),
  q('khuzestan_lali', 'izeh_khuzestan', 'لالی', 'Lali', 32.3292, 49.0928, ['لالی', 'لالی', 'Lali']),
  q('khuzestan_ramhormoz', 'izeh_khuzestan', 'ڕامهۆرمۆز', 'Ramhormoz', 31.28, 49.6033, ['ڕامهۆرمۆز', 'رامهرمز', 'Ramhormoz']),
  q('khuzestan_behbahan', 'izeh_khuzestan', 'بەهبەهان', 'Behbahan', 30.5958, 50.2417, ['بەهبەهان', 'بهبهان', 'Behbahan']),
  q('khuzestan_gotvand', 'izeh_khuzestan', 'گۆتوەند', 'Gotvand', 32.2536, 48.8172, ['گۆتوەند', 'گتوند', 'Gotvand']),
  q('khuzestan_mahshahr', 'izeh_khuzestan', 'ماەشەهر', 'Mahshahr', 30.5589, 49.1981, ['ماەشەهر', 'ماهشهر', 'Mahshahr']),
  q('khuzestan_hendijan', 'izeh_khuzestan', 'هێندیجان', 'Hendijan', 30.2364, 49.7119, ['هێندیجان', 'هندیجان', 'Hendijan']),
  q('khuzestan_andika', 'izeh_khuzestan', 'ئەندیکا', 'Andika', 32.1642, 49.4919, ['ئەندیکا', 'اندیکا', 'Andika']),
];
