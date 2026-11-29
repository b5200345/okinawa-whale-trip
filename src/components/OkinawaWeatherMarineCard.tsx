import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Waves, Wind, Thermometer, CloudSun, ChevronDown } from 'lucide-react';

interface WeatherMarineData {
  fetchedAt: number;
  naha: {
    tempC: number;
    weatherCode: number;
    windKmh: number;
    windDeg: number;
  };
  kerama: {
    waveHeightM: number;
    wavePeriodS: number;
    seaTempC: number;
  };
  daily: {
    date: string;
    tempMax: number;
    tempMin: number;
    rainProb: number;
    waveMaxM: number | null;
  }[];
}

const CACHE_TTL_MS = 10 * 60 * 1000;
let cachedWeatherMarine: WeatherMarineData | null = null;

function describeWmoCode(code: number): { label: string; emoji: string } {
  if (code === 0) return { label: '晴朗無雲', emoji: '☀️' };
  if (code === 1) return { label: '大致晴朗', emoji: '🌤️' };
  if (code === 2) return { label: '多雲時晴', emoji: '⛅' };
  if (code === 3) return { label: '陰天多雲', emoji: '☁️' };
  if (code === 45 || code === 48) return { label: '有霧', emoji: '🌫️' };
  if (code >= 51 && code <= 57) return { label: '毛毛細雨', emoji: '🌦️' };
  if (code >= 61 && code <= 65) return { label: '降雨', emoji: '🌧️' };
  if (code >= 80 && code <= 82) return { label: '陣雨', emoji: '🌦️' };
  if (code >= 95) return { label: '雷陣雨', emoji: '⛈️' };
  return { label: '多雲', emoji: '⛅' };
}

function formatWindDir(deg: number): string {
  const dirs = ['北風', '東北風', '東風', '東南風', '南風', '西南風', '西風', '西北風'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function formatShortDateLabel(isoDate: string, idx: number): string {
  if (idx === 0) return '今天';
  if (idx === 1) return '明天';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${Number(parts[1])}/${Number(parts[2])}`;
  }
  return isoDate;
}

function getWaveAssessment(waveM: number): {
  badge: string;
  toneClass: string;
  advice: string;
} {
  if (waveM < 1.0) {
    return {
      badge: '海況平穩',
      toneClass: 'bg-[#dcfce7] text-[#15803d]',
      advice: '目前慶良間海域浪況平穩，適合出海觀察；易暈船者仍建議提前服藥。',
    };
  }
  if (waveM <= 1.8) {
    return {
      badge: '微至中浪',
      toneClass: 'bg-[#fef3c7] text-[#b45309]',
      advice: '外海略有起伏搖晃，出海前 30–60 分鐘建議先吃暈船藥並注意保暖防風。',
    };
  }
  return {
    badge: '外海浪大',
    toneClass: 'bg-[#fee2e2] text-[#b91c1c]',
    advice: '慶良間外海風浪偏大，務必提早吞暈船藥、船上抓穩扶手，實際出船依船長判斷。',
  };
}

interface OkinawaWeatherMarineCardProps {
  dayWeatherHint?: string;
  className?: string;
}

export function OkinawaWeatherMarineCard({
  dayWeatherHint,
  className = '',
}: OkinawaWeatherMarineCardProps) {
  const [data, setData] = useState<WeatherMarineData | null>(() => {
    if (cachedWeatherMarine && Date.now() - cachedWeatherMarine.fetchedAt < CACHE_TTL_MS) {
      return cachedWeatherMarine;
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(() => !data);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const fetchLatest = useCallback(async (force = false) => {
    if (!force && cachedWeatherMarine && Date.now() - cachedWeatherMarine.fetchedAt < CACHE_TTL_MS) {
      setData(cachedWeatherMarine);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [weatherRes, marineRes] = await Promise.all([
        fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=26.2124&longitude=127.6792&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo&forecast_days=3'
        ),
        fetch(
          'https://marine-api.open-meteo.com/v1/marine?latitude=26.195&longitude=127.415&current=wave_height,wave_period,sea_surface_temperature&daily=wave_height_max&timezone=Asia%2FTokyo&forecast_days=3'
        ),
      ]);

      if (!weatherRes.ok || !marineRes.ok) {
        throw new Error('weather_fetch_failed');
      }

      const [weatherJson, marineJson] = await Promise.all([
        weatherRes.json(),
        marineRes.json(),
      ]);

      const times: string[] = weatherJson?.daily?.time || [];
      const daily = times.slice(0, 3).map((dateStr, idx) => ({
        date: dateStr,
        tempMax: Math.round(weatherJson?.daily?.temperature_2m_max?.[idx] ?? 22),
        tempMin: Math.round(weatherJson?.daily?.temperature_2m_min?.[idx] ?? 17),
        rainProb: Math.round(weatherJson?.daily?.precipitation_probability_max?.[idx] ?? 0),
        waveMaxM:
          typeof marineJson?.daily?.wave_height_max?.[idx] === 'number'
            ? Number(marineJson.daily.wave_height_max[idx].toFixed(1))
            : null,
      }));

      const parsed: WeatherMarineData = {
        fetchedAt: Date.now(),
        naha: {
          tempC: Number((weatherJson?.current?.temperature_2m ?? 20).toFixed(1)),
          weatherCode: Number(weatherJson?.current?.weather_code ?? 2),
          windKmh: Number(weatherJson?.current?.wind_speed_10m ?? 12),
          windDeg: Number(weatherJson?.current?.wind_direction_10m ?? 0),
        },
        kerama: {
          waveHeightM: Number((marineJson?.current?.wave_height ?? 1.2).toFixed(1)),
          wavePeriodS: Number((marineJson?.current?.wave_period ?? 7.0).toFixed(1)),
          seaTempC: Number((marineJson?.current?.sea_surface_temperature ?? 22.0).toFixed(1)),
        },
        daily,
      };

      cachedWeatherMarine = parsed;
      setData(parsed);
    } catch {
      setError('暫時無法取得即時海象（海上無訊號時屬正常現象）');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLatest(false);
  }, [fetchLatest]);

  const weatherMeta = data ? describeWmoCode(data.naha.weatherCode) : null;
  const waveAssess = data ? getWaveAssessment(data.kerama.waveHeightM) : null;
  const windMs = data ? (data.naha.windKmh / 3.6).toFixed(1) : '--';
  const windDir = data ? formatWindDir(data.naha.windDeg) : '';

  const wetsuitHint = data
    ? data.kerama.seaTempC < 23
      ? `表層海溫 ${data.kerama.seaTempC}°C 偏涼，建議 5mm 防寒衣＋頭套背心／船潛外套保暖。`
      : `表層海溫 ${data.kerama.seaTempC}°C 較舒適，出水吹海風仍建議穿防寒衣與防風外套。`
    : '';

  return (
    <div
      className={`rounded-2xl border border-[#e7e2d8] bg-white px-3.5 py-3 ${className}`}
    >
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="shrink-0 text-[#0284c7]">
            <CloudSun className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#6b7280]">
              <span>氣候 / 海況參考</span>
              {waveAssess && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold leading-none ${waveAssess.toneClass}`}
                >
                  即時・{waveAssess.badge}
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[14.5px] font-bold leading-snug text-[#0f293a]">
              {dayWeatherHint ||
                (data && weatherMeta
                  ? `${weatherMeta.emoji} 那霸 ${data.naha.tempC}°C · 慶良間浪 ${data.kerama.waveHeightM}m`
                  : '那霸天氣與慶良間海象')}
            </div>
            <div className="mt-0.5 truncate text-[11.5px] font-semibold text-[#0369a1] tabular-nums">
              {data && weatherMeta
                ? `即時：那霸 ${weatherMeta.emoji} ${data.naha.tempC}°C · 慶良間浪 ${data.kerama.waveHeightM}m · 海溫 ${data.kerama.seaTempC}°C`
                : loading
                ? '讀取即時那霸天氣與慶良間海象...'
                : '點擊展開查看即時海象與 3 日預報'}
            </div>
          </div>
        </div>

        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#f4f0e8] text-[#57534e]">
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <div className="mt-3 border-t border-[#ede8df] pt-3">
          {loading && !data ? (
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((n) => (
                <div
                  key={n}
                  className="h-[70px] animate-pulse rounded-2xl bg-[#f0f9ff]"
                />
              ))}
            </div>
          ) : error && !data ? (
            <div className="rounded-2xl bg-[#faf7f2] px-3.5 py-3 text-[13px] font-medium text-[#57534e]">
              {error}
            </div>
          ) : data && weatherMeta && waveAssess ? (
            <div className="space-y-2.5">
              {/* 核心 3 項實況指標 */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-[#faf7f2] px-2.5 py-2.5 text-center">
                  <div className="text-[11px] font-bold text-[#57534e]">那霸氣溫</div>
                  <div className="mt-1 flex items-center justify-center gap-1 text-[18px] font-black text-[#0f293a] tabular-nums">
                    <span className="text-[16px]">{weatherMeta.emoji}</span>
                    <span>{data.naha.tempC}°</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] font-semibold text-[#0369a1]">
                    {weatherMeta.label}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#f0f9ff] px-2.5 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-[#0369a1]">
                    <Waves className="h-3 w-3" />
                    <span>慶良間浪高</span>
                  </div>
                  <div className="mt-1 text-[18px] font-black text-[#0c4a6e] tabular-nums">
                    {data.kerama.waveHeightM}m
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#57534e] tabular-nums">
                    週期 {data.kerama.wavePeriodS}s
                  </div>
                </div>

                <div className="rounded-2xl bg-[#f0fdfa] px-2.5 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-[#0f766e]">
                    <Thermometer className="h-3 w-3" />
                    <span>慶良間海溫</span>
                  </div>
                  <div className="mt-1 text-[18px] font-black text-[#115e59] tabular-nums">
                    {data.kerama.seaTempC}°C
                  </div>
                  <div className="mt-0.5 flex items-center justify-center gap-0.5 truncate text-[11px] font-semibold text-[#57534e] tabular-nums">
                    <Wind className="h-3 w-3 shrink-0 text-[#0f766e]" />
                    <span>
                      {windDir} {windMs}m/s
                    </span>
                  </div>
                </div>
              </div>

              {/* 動態出海判讀與建議 */}
              <div className="rounded-2xl border border-[#e7e2d8] bg-[#faf7f2]/80 px-3 py-2.5 text-[12.5px] leading-relaxed text-[#44403c]">
                <p className="font-bold text-[#0f293a]">{waveAssess.advice}</p>
                <p className="mt-1 text-[12px] text-[#57534e]">{wetsuitHint}</p>
              </div>

              {/* 未來 3 日趨勢預報 */}
              {data.daily.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11.5px] font-extrabold text-[#57534e]">
                    未來 3 日氣溫與慶良間最大浪高
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {data.daily.map((d, idx) => (
                      <div
                        key={d.date}
                        className="rounded-2xl border border-[#ede8df] bg-white px-2.5 py-2 text-center"
                      >
                        <div className="text-[11.5px] font-extrabold text-[#0f293a]">
                          {formatShortDateLabel(d.date, idx)}
                        </div>
                        <div className="mt-1 text-[12.5px] font-bold text-[#44403c] tabular-nums">
                          {d.tempMin}°–{d.tempMax}°
                        </div>
                        <div className="mt-0.5 text-[11px] font-semibold text-[#0369a1] tabular-nums">
                          降雨 {d.rainProb}%
                        </div>
                        {d.waveMaxM !== null && (
                          <div className="mt-0.5 text-[11px] font-bold text-[#0f766e] tabular-nums">
                            最高浪 {d.waveMaxM}m
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 更新時間與手動重新整理 */}
              <div className="flex items-center justify-between pt-0.5 text-[11.5px] font-semibold text-[#78716c]">
                <span>
                  Open-Meteo 實況 ·{' '}
                  {new Date(data.fetchedAt).toLocaleTimeString('zh-TW', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  更新
                </span>
                <button
                  type="button"
                  onClick={() => fetchLatest(true)}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-full bg-[#f0f9ff] px-2.5 py-1 text-[11.5px] font-bold text-[#0369a1] transition active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                  <span>重新整理</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
