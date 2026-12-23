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
 * ڕۆژئاوای کوردستان (West Kurdistan / Rojava)
 * هەموو قەزا (مناطق) و ناحیەکانی: حەسەکە/قامیشلۆ/گرێ سپی، کۆبانێ، عەفرین
 */
export const WEST_KURDISTAN_DISTRICTS: KurdishDistrictItem[] = [
  // =========================================================================
  // 1. حەسەکە، قامیشلۆ و گرێ سپی (Hasakah, Qamishlo & Gire Spi)
  // =========================================================================
  q('hasakah_center', 'hasakah', 'حەسەکە (ناوەند)', 'Al-Hasakah Center', 36.5024, 40.7477, ['حەسەکە', 'الحسكة', 'Hasakah', 'Hesekê'], 0.055),
  n('hasakah_tal_tamr', 'hasakah', 'hasakah_center', 'تەلتەمر', 'Tal Tamr', 36.6525, 40.3719, ['تەلتەمر', 'تل تمر', 'Tal Tamr']),
  n('hasakah_shadadi', 'hasakah', 'hasakah_center', 'شەدادی', 'Al-Shaddadi', 36.0581, 40.7289, ['شەدادی', 'الشدادة', 'Shaddadi']),
  n('hasakah_hol', 'hasakah', 'hasakah_center', 'هۆل', 'Al-Hol', 36.3919, 41.1489, ['هۆل', 'الهول', 'Al-Hol']),
  n('hasakah_arisha', 'hasakah', 'hasakah_center', 'عەریشە', 'Al-Arisha', 36.2258, 40.7589, ['عەریشە', 'العريشة', 'Arisha']),
  n('hasakah_bir_al_helu', 'hasakah', 'hasakah_center', 'بیئر حلو (ئەلوردیە)', 'Bir al-Helu', 36.6158, 41.0089, ['بیئر حلو', 'بئر الحلو', 'Bir al-Helu']),
  n('hasakah_markada', 'hasakah', 'hasakah_center', 'مەرکەدە', 'Markada', 35.7589, 40.7758, ['مەرکەدە', 'مركدة', 'Markada']),

  q('hasakah_qamishlo', 'hasakah', 'قامشلۆ', 'Qamishlo', 37.0519, 41.2244, ['قامشلۆ', 'قامیشلۆ', 'القامشلي', 'Qamishlo', 'Qamishli', 'Qamişlo'], 0.055),
  n('hasakah_amude', 'hasakah', 'hasakah_qamishlo', 'عاموودا', 'Amuda', 37.1042, 40.9289, ['عاموودا', 'عامودا', 'Amuda', 'Amûdê'], 0.036),
  n('hasakah_tirbespi', 'hasakah', 'hasakah_qamishlo', 'تربەسپی (قەحتانیە)', 'Tirbespi (Al-Qahtaniyah)', 37.0419, 41.5258, ['تربەسپی', 'قەحتانیە', 'القحطانية', 'Tirbespî', 'Qahtaniyah']),
  n('hasakah_til_hemis', 'hasakah', 'hasakah_qamishlo', 'تەل حەمیس', 'Til Hemis (Tal Hamis)', 36.7525, 41.3919, ['تەل حەمیس', 'تل حميس', 'Til Hemis']),
  n('hasakah_til_berak', 'hasakah', 'hasakah_qamishlo', 'تەل بەراک', 'Tal Brak', 36.6889, 41.0639, ['تەل بەراک', 'تل براك', 'Tal Brak']),

  q('hasakah_derik', 'hasakah', 'دێریک (مالکییە)', 'Derik (Al-Malikiyah)', 37.1772, 42.1403, ['دێریک', 'المالكية', 'Derik', 'Dêrik', 'Malikiyah']),
  n('hasakah_girke_lege', 'hasakah', 'hasakah_derik', 'گرکێ لەگێ (مەعبەدە)', 'Girke Lege (Al-Maabadah)', 37.0089, 41.9308, ['گرکێ لەگێ', 'مەعبەدە', 'المعبدة', 'Girkê Legê']),
  n('hasakah_rimelan', 'hasakah', 'hasakah_derik', 'ڕمێلان', 'Rimelan (Rmelan)', 36.9939, 41.9589, ['ڕمێلان', 'رميلان', 'Rimelan']),
  n('hasakah_cil_axa', 'hasakah', 'hasakah_derik', 'چل ئاغا (جەوادەیە)', 'Cil Axa (Al-Jawadiyah)', 36.9958, 41.7358, ['چل ئاغا', 'الجوادية', 'Çil Axa']),
  n('hasakah_til_kocer', 'hasakah', 'hasakah_derik', 'تەل کۆچەر (یەعروبیە)', 'Til Kocer (Al-Yaarubiyah)', 36.8119, 42.0639, ['تەل کۆچەر', 'اليعربية', 'Til Koçer']),

  q('hasakah_sere_kaniye', 'hasakah', 'سەرێ کانی (واشۆکانی)', 'Sere Kaniye (Ras al-Ayn)', 36.8508, 40.0706, ['سەرێ کانی', 'رأس العين', 'واشۆکانی', 'Sere Kaniye', 'Ras al-Ayn']),
  n('hasakah_dirbasiya', 'hasakah', 'hasakah_sere_kaniye', 'درباسیە', 'Al-Darbasiyah (Dirbesiye)', 37.0719, 40.6519, ['درباسیە', 'الدرباسية', 'Dirbêsiyê', 'Darbasiyah']),
  n('hasakah_abu_rasin', 'hasakah', 'hasakah_sere_kaniye', 'زرکان (ئەبو ڕاسین)', 'Zirgan (Abu Rasin)', 36.8058, 40.3158, ['زرکان', 'ئەبو ڕاسین', 'أبو راسين', 'Zirgan']),

  q('hasakah_gire_spi', 'hasakah', 'گرێ سپی (تەل ئەبیەز)', 'Gire Spi (Tell Abyad)', 36.6975, 38.9572, ['گرێ سپی', 'تل أبيض', 'Gire Spi', 'Girê Spî', 'Tell Abyad']),
  n('hasakah_suluk', 'hasakah', 'hasakah_gire_spi', 'سلووک', 'Suluk', 36.5919, 39.1189, ['سلووک', 'سلوك', 'Suluk']),
  n('hasakah_ayn_issa', 'hasakah', 'hasakah_gire_spi', 'عەین عیسا', 'Ayn Issa', 36.3858, 38.8469, ['عەین عیسا', 'عين عيسى', 'Ayn Issa']),

  // =========================================================================
  // 2. کۆبانێ (Kobani)
  // =========================================================================
  q('kobani_center', 'kobani', 'کۆبانی (ناوەند)', 'Kobani Center', 36.8906, 38.3539, ['کۆبانی', 'کۆبانێ', 'كوباني', 'عين العرب', 'Kobani', 'Kobanî']),
  n('kobani_sirin', 'kobani', 'kobani_center', 'سەڕین', 'Sarrin (Sirin)', 36.5889, 38.2958, ['سەڕین', 'صرين', 'Sarrin']),
  n('kobani_sexlere', 'kobani', 'kobani_center', 'شێخلەر (شییوخی)', 'Shuyukh (Sexler)', 36.7558, 38.0758, ['شێخلەر', 'شيوخ', 'Shuyukh']),
  n('kobani_celebiye', 'kobani', 'kobani_center', 'چەلەبییە', 'Al-Jalabiya (Celebiye)', 36.5758, 38.6658, ['چەلەبییە', 'الجلبية', 'Çelebiyê']),
  q('kobani_manbij', 'kobani', 'مەنبج', 'Manbij', 36.5281, 37.9549, ['مەنبج', 'منبج', 'Manbij']),

  // =========================================================================
  // 3. عەفرین (Afrin / Efrin) — قەزا و هەموو ٧ ناحیەکان
  // =========================================================================
  q('afrin_center', 'afrin', 'عەفرین (چیای کوردان)', 'Afrin Center', 36.5119, 36.8694, ['عەفرین', 'عفرين', 'Afrin', 'Efrîn', 'چیای کورمێنج']),
  n('afrin_jinderes', 'afrin', 'afrin_center', 'جندرێس', 'Jinderes', 36.3958, 36.6869, ['جندرێس', 'جنديرس', 'Jinderes', 'Cindirês'], 0.036),
  n('afrin_rajo', 'afrin', 'afrin_center', 'ڕاجۆ', 'Rajo', 36.6789, 36.6639, ['ڕاجۆ', 'راجو', 'Rajo', 'Raco']),
  n('afrin_bulbul', 'afrin', 'afrin_center', 'بلبل', 'Bulbul', 36.7742, 36.8289, ['بلبل', 'Bilbil', 'Bulbul']),
  n('afrin_sharran', 'afrin', 'afrin_center', 'شەرا', 'Sharran (Sera)', 36.6258, 36.9358, ['شەرا', 'شران', 'Sharran', 'Şera']),
  n('afrin_shaykh_hadid', 'afrin', 'afrin_center', 'شێخ حەدید (شیێ)', 'Shaykh al-Hadid (Siye)', 36.5089, 36.5889, ['شێخ حەدید', 'شیێ', 'شيخ الحديد', 'Şiyê']),
  n('afrin_maabatli', 'afrin', 'afrin_center', 'مەعبەتلی (ماباتا)', 'Maabatli (Mabata)', 36.5658, 36.7489, ['مەعبەتلی', 'ماباتا', 'معبطلي', 'Mabata']),
  n('afrin_sherawa', 'afrin', 'afrin_center', 'شێراوا (باسۆتا / باسەلە)', 'Sherawa (Basuta)', 36.4639, 36.9058, ['شێراوا', 'باسۆتا', 'شيراوا', 'Şêrawa']),
];
