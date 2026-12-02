'use client';

import { memo, useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Wind,
  CloudRain,
  Cloud,
  CloudLightning,
  Snowflake,
  AlertCircle,
  MapPin,
  ChevronDown,
  Check,
  Navigation,
  Droplets,
} from 'lucide-react';
import { useWeather } from './weather/useWeather';
import { SYDNEY_REGIONS } from './weather/constants';
import { useTypedTranslation } from '@/lib/hooks/useTypedTranslation';
import type { TranslationKey } from '@/lib/i18n/translations';

const WeatherWidget = memo(() => {
  const { t } = useTypedTranslation();
  const { weatherData, loading, selectedRegion, handleRegionChange, retry, useGps, enableGps } =
    useWeather();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!isDropdownOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-weather-widget]')) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [isDropdownOpen]);

  // Weather styles with improved icon sizes (w-4 h-4) for better visibility
  // and consistent text coloring for both light and dark modes
  const styles = {
    sunny: {
      gradient: 'from-amber-400 via-orange-400 to-yellow-500',
      icon: <Sun className="w-4 h-4 drop-shadow-sm" />,
      label: t('weather_sunny' as TranslationKey),
      textClass: 'text-amber-950',
    },
    cloudy: {
      gradient: 'from-slate-400 via-gray-400 to-zinc-500',
      icon: <Cloud className="w-4 h-4 drop-shadow-sm" />,
      label: t('weather_cloudy' as TranslationKey),
      textClass: 'text-slate-900',
    },
    rainy: {
      gradient: 'from-blue-500 via-indigo-500 to-cyan-500',
      icon: <CloudRain className="w-4 h-4 drop-shadow-sm" />,
      label: t('weather_rainy' as TranslationKey),
      textClass: 'text-white',
    },
    thunder: {
      gradient: 'from-purple-800 via-slate-800 to-indigo-900',
      icon: <CloudLightning className="w-4 h-4 drop-shadow-[0_0_4px_rgba(253,224,71,0.6)]" />,
      label: t('weather_stormy' as TranslationKey),
      textClass: 'text-white',
    },
    snowy: {
      gradient: 'from-blue-100 via-slate-100 to-indigo-200',
      icon: <Snowflake className="w-4 h-4" />,
      label: t('weather_snowy' as TranslationKey),
      textClass: 'text-slate-800',
    },
    windy: {
      gradient: 'from-teal-400 via-emerald-400 to-cyan-500',
      icon: <Wind className="w-4 h-4" />,
      label: t('weather_windy' as TranslationKey),
      textClass: 'text-teal-950',
    },
    night: {
      gradient: 'from-indigo-900 via-purple-900 to-slate-900',
      icon: <Moon className="w-4 h-4 drop-shadow-[0_0_6px_rgba(199,210,254,0.4)]" />,
      label: t('weather_night' as TranslationKey),
      textClass: 'text-white',
    },
  };
  type StyleKey = keyof typeof styles;

  if (!weatherData) {
    if (loading) {
      return (
        <div className="h-7 px-3 rounded-full bg-mq-background-secondary animate-pulse flex items-center justify-center shadow-inner">
          <span className="text-mq-content-tertiary font-medium text-[9px]">{t('loading')}</span>
        </div>
      );
    }

    return (
      <button
        onClick={retry}
        className="h-7 px-3 rounded-full bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/50 flex items-center justify-center gap-1 shadow-sm text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors"
      >
        <AlertCircle className="w-3 h-3" aria-hidden="true" />
        <span className="text-[9px] font-medium">{t('retry')}</span>
      </button>
    );
  }

  const currentStyle = styles[weatherData.vibe as StyleKey] ?? styles.sunny;
  const label = currentStyle.label ?? weatherData.condition;
  const icon = currentStyle.icon;
  const textClass = currentStyle.textClass ?? 'text-mq-content';

  return (
    <div className="relative" data-weather-widget>
      <button
        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
        className={`
          relative overflow-hidden
          flex items-center gap-1.5
          h-7 rounded-full shadow-sm
          bg-gradient-to-r ${currentStyle.gradient}
          px-2.5 transition-all duration-300 hover:scale-[1.03] hover:shadow-md
          border border-white/20
          focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-mq-primary
        `}
        title={`${weatherData.condition} · ${weatherData.temp}°C · ${weatherData.location} ${t('clickToChangeLocation')}`}
        aria-label={t('weatherAriaLabel' as TranslationKey, {
          location: weatherData.location,
          condition: weatherData.condition,
          temp: weatherData.temp,
        })}
        aria-expanded={isDropdownOpen}
        aria-haspopup="listbox"
      >
        {/* Icon */}
        <div className={`relative shrink-0 ${textClass}`}>{icon}</div>

        {/* Temperature */}
        <div className={`flex items-center gap-1 ${textClass}`}>
          <span className="text-xs font-bold tabular-nums leading-none">{weatherData.temp}°</span>
          <span className="text-[9px] font-medium opacity-90 hidden xl:inline">{label}</span>
        </div>

        {/* Location indicator with dropdown chevron */}
        <div className={`flex items-center gap-0.5 ${textClass} opacity-75`}>
          <MapPin className="w-3 h-3" aria-hidden="true" />
          <ChevronDown
            className={`w-3 h-3 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </div>

        {/* Subtle overlay for depth */}
        <div className="absolute inset-0 bg-gradient-to-b from-white/15 to-transparent pointer-events-none" />
      </button>

      {/* Detailed Weather Card Dropdown */}
      {isDropdownOpen && (
        <div className="absolute top-full right-0 mt-2 w-72 bg-mq-card-background border border-mq-border rounded-xl shadow-xl z-[100] animate-in fade-in slide-in-from-top-2 duration-200">
          {/* Detailed metrics section */}
          <div className="p-4 border-b border-mq-border bg-gradient-to-b from-mq-background-secondary/50 to-transparent">
            <div className="flex justify-between items-start mb-3">
              <div>
                <h4 className="font-semibold text-mq-content">{weatherData.location}</h4>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-sm bg-mq-primary/10 text-mq-primary uppercase tracking-wider">
                    {weatherData.locationType === 'gps'
                      ? t('deviceGps')
                      : weatherData.locationType === 'saved'
                        ? t('savedLocation')
                        : t('approxLocation')}
                  </span>
                  {weatherData.timestamp && <WeatherTimestamp timestamp={weatherData.timestamp} />}
                </div>
              </div>
              <div
                className={`p-2 rounded-lg bg-gradient-to-br ${currentStyle.gradient} text-white shadow-sm`}
              >
                {icon}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-y-3 gap-x-4 mt-2">
              <div className="flex flex-col">
                <span className="text-[10px] text-mq-content-tertiary font-medium">
                  {t('temperature')}
                </span>
                <span className="text-lg font-bold text-mq-content mt-0.5 tabular-nums leading-none">
                  {weatherData.temp}°
                  <small className="text-xs text-mq-content-secondary line-through ml-1">
                    {weatherData.apparentTemp}°
                  </small>
                </span>
                <span className="text-[10px] text-mq-content-secondary mt-1 tracking-tight">
                  {t('feelsLike', { temp: weatherData.apparentTemp ?? weatherData.temp })}
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] text-mq-content-tertiary font-medium">
                  {t('condition')}
                </span>
                <span className="text-sm font-medium text-mq-content mt-1">
                  {weatherData.condition}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-blue-500/10 text-blue-500 dark:text-blue-400">
                  <Droplets className="w-3.5 h-3.5" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-mq-content-tertiary font-medium">
                    {t('rainChance')}
                  </span>
                  <span className="text-xs font-semibold text-mq-content tabular-nums">
                    {weatherData.precipProb ?? 0}%
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400">
                  <Wind className="w-3.5 h-3.5" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] text-mq-content-tertiary font-medium">
                    {t('windy')}
                  </span>
                  <span className="text-xs font-semibold text-mq-content tabular-nums">
                    {weatherData.windSpeed ?? 0} km/h
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Location Controls */}
          <div className="p-2">
            <div className="px-2 py-1.5 pb-2">
              <span className="text-[10px] font-semibold text-mq-content-tertiary uppercase tracking-wider">
                {t('selectLocationSource')}
              </span>
            </div>

            <button
              onClick={() => {
                enableGps();
                setIsDropdownOpen(false);
              }}
              className={`
                w-full px-3 py-2 text-left text-sm flex items-center justify-between
                transition-colors rounded-md
                ${useGps ? 'bg-mq-primary/10 text-mq-primary font-medium' : 'text-mq-content hover:bg-mq-background-secondary'}
              `}
              role="option"
              aria-selected={useGps}
            >
              <span className="flex items-center gap-2">
                <Navigation
                  className={`w-3.5 h-3.5 ${useGps ? 'text-mq-primary' : 'text-mq-content-tertiary'}`}
                />
                {t('currentLocationGps')}
              </span>
              {useGps && <Check className="w-4 h-4 text-mq-primary" />}
            </button>

            <div className="mt-1 max-h-[140px] overflow-y-auto pr-1 stylish-scrollbar">
              {SYDNEY_REGIONS.map((region) => {
                const isSelected = !useGps && selectedRegion.id === region.id;
                return (
                  <button
                    key={region.id}
                    onClick={() => {
                      handleRegionChange(region);
                      setIsDropdownOpen(false);
                    }}
                    className={`
                      w-full px-3 py-1.5 text-left text-sm flex items-center justify-between
                      transition-colors rounded-md mt-0.5
                      ${isSelected ? 'bg-mq-background-secondary text-mq-content font-medium' : 'text-mq-content-secondary hover:bg-mq-background-secondary/50'}
                    `}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 opacity-50" />
                      {region.name}
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 opacity-70" />}
                  </button>
                );
              })}
            </div>
            <WeatherCredit source={weatherData.source} />
          </div>
        </div>
      )}
    </div>
  );
});

WeatherWidget.displayName = 'WeatherWidget';

/**
 * Data credit for the weather provider. Open-Meteo's data is CC BY 4.0 and
 * requires attribution; Google weather is credited too. Provider names are
 * not translated.
 */
export function WeatherCredit({ source }: { source?: string }) {
  if (source === 'open-meteo') {
    return (
      <p className="mt-2 border-t border-mq-border px-3 pt-2 text-[11px] text-mq-content-tertiary">
        Weather data by{' '}
        <a
          href="https://open-meteo.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-mq-content"
        >
          Open-Meteo.com
        </a>{' '}
        (CC BY 4.0)
      </p>
    );
  }
  if (source === 'google-weather') {
    return (
      <p className="mt-2 border-t border-mq-border px-3 pt-2 text-[11px] text-mq-content-tertiary">
        Weather data © Google
      </p>
    );
  }
  return null;
}

const WeatherTimestamp = memo(({ timestamp }: { timestamp: number }) => {
  const { t } = useTypedTranslation();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const diffMs = now - timestamp;
  const mins = Math.max(0, Math.round(diffMs / 60000));

  return (
    <span className="text-[10px] text-mq-content-tertiary">
      {t('updatedAgo', { minutes: mins })}
    </span>
  );
});

WeatherTimestamp.displayName = 'WeatherTimestamp';

export default WeatherWidget;
