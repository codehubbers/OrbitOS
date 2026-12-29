import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import {
  formatForecastDay,
  formatTemperature,
  formatWindSpeed,
  getWeatherCondition,
} from '@/lib/weather';

export default function WeatherView({ weather, compact = false, onOpen }) {
  const { t, locale } = useI18n();
  const { theme } = useTheme();
  const {
    unit,
    location,
    forecast,
    loading,
    locationStatus,
    error,
    cityQuery,
    setCityQuery,
    searchResults,
    searching,
    searchCity,
    selectLocation,
    requestLocation,
    changeUnit,
  } = weather;
  const current = forecast?.current;
  const condition = current
    ? getWeatherCondition(current.weather_code, current.is_day === 1)
    : null;
  const conditionLabel = condition ? t(condition.labelKey) : '';
  const locationName =
    location?.name === 'weather.currentLocation' ||
    location?.name === 'weather.savedLocation'
      ? t(location.name)
      : location?.name || t('apps.weather');
  const forecastDays = forecast?.daily
    ? forecast.daily.time.slice(1, 6).map((date, index) => ({
        date,
        code: forecast.daily.weather_code[index + 1],
        high: forecast.daily.temperature_2m_max[index + 1],
        low: forecast.daily.temperature_2m_min[index + 1],
      }))
    : [];

  return (
    <div
      className={`${compact ? 'bg-slate-900/85 text-white' : `${theme.app.bg} ${theme.app.text}`} h-full overflow-y-auto p-4`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className={`${compact ? 'text-base' : 'text-xl'} font-semibold`}>
            {locationName}
          </h2>
          {location?.country && (
            <p
              className={`text-xs ${compact ? 'text-slate-300' : theme.app.text_subtle}`}
            >
              {location.country}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <div
            className={`flex rounded-md p-0.5 ${compact ? 'bg-white/10' : 'bg-gray-200'}`}
            aria-label={t('weather.temperatureUnit')}
          >
            {['C', 'F'].map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={unit === item}
                onClick={() => changeUnit(item)}
                className={`rounded px-2 py-1 text-xs font-medium ${
                  unit === item
                    ? 'bg-blue-500 text-white'
                    : compact
                      ? 'text-slate-200 hover:bg-white/10'
                      : 'text-gray-600 hover:bg-gray-300'
                }`}
              >
                °{item}
              </button>
            ))}
          </div>
          {onOpen && (
            <button
              type="button"
              onClick={onOpen}
              className="rounded px-2 py-1 text-xs text-blue-300 hover:bg-white/10"
            >
              {t('weather.open')}
            </button>
          )}
        </div>
      </div>

      <form onSubmit={searchCity} className="relative mt-3">
        <div className="flex gap-2">
          <input
            type="search"
            value={cityQuery}
            onChange={(event) => setCityQuery(event.target.value)}
            placeholder={t('weather.searchPlaceholder')}
            aria-label={t('weather.searchPlaceholder')}
            className={`min-w-0 flex-1 rounded-md border px-3 py-1.5 text-sm ${
              compact
                ? 'border-white/20 bg-white/10 text-white placeholder-slate-300'
                : theme.app.input
            }`}
          />
          <button
            type="submit"
            disabled={searching || !cityQuery.trim()}
            className="rounded-md bg-blue-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-50"
          >
            {searching ? t('weather.searching') : t('weather.search')}
          </button>
        </div>
        {searchResults.length > 0 && (
          <ul
            className={`absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-md border shadow-lg ${
              compact ? 'border-white/20 bg-slate-800' : theme.app.dropdown_bg
            }`}
            aria-label={t('weather.searchResults')}
          >
            {searchResults.map((result) => (
              <li key={result.id}>
                <button
                  type="button"
                  onClick={() => selectLocation(result)}
                  className={`w-full px-3 py-2 text-left text-sm ${
                    compact
                      ? 'hover:bg-white/10'
                      : theme.app.dropdown_item_hover
                  }`}
                >
                  <span className="font-medium">{result.name}</span>
                  <span
                    className={
                      compact ? 'text-slate-300' : theme.app.text_subtle
                    }
                  >
                    {result.admin1 ? `, ${result.admin1}` : ''}
                    {result.country ? `, ${result.country}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      <button
        type="button"
        onClick={requestLocation}
        className={`mt-2 text-xs ${compact ? 'text-blue-300' : 'text-blue-600'} hover:underline`}
      >
        {t('weather.useCurrentLocation')}
      </button>

      {error && (
        <p
          role="alert"
          className={`mt-3 rounded-md px-3 py-2 text-sm ${
            compact ? 'bg-red-400/20 text-red-100' : 'bg-red-50 text-red-700'
          }`}
        >
          {error}
        </p>
      )}

      {(loading || locationStatus === 'locating') && !current && (
        <p className="py-12 text-center text-sm" role="status">
          {locationStatus === 'locating'
            ? t('weather.locating')
            : t('weather.loading')}
        </p>
      )}

      {current && condition && (
        <>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-blue-500/15 p-4">
            <div>
              <div
                className={`${compact ? 'text-4xl' : 'text-5xl'} font-light`}
              >
                {formatTemperature(current.temperature_2m, unit)}
              </div>
              <p className="mt-1 text-sm font-medium">{conditionLabel}</p>
              <p
                className={`mt-1 text-xs ${compact ? 'text-slate-300' : theme.app.text_subtle}`}
              >
                {t('weather.feelsLike', {
                  temp: formatTemperature(current.apparent_temperature, unit),
                })}
              </p>
            </div>
            <span
              className={`${compact ? 'text-5xl' : 'text-6xl'}`}
              role="img"
              aria-label={conditionLabel}
            >
              {condition.icon}
            </span>
          </div>

          <div
            className={`mt-3 grid grid-cols-3 gap-2 text-center text-xs ${compact ? 'text-slate-200' : ''}`}
          >
            <div
              className={`rounded-lg p-2 ${compact ? 'bg-white/5' : theme.app.table}`}
            >
              <p className={compact ? 'text-slate-300' : theme.app.text_subtle}>
                {t('weather.humidity')}
              </p>
              <p className="mt-1 font-semibold">
                {current.relative_humidity_2m}%
              </p>
            </div>
            <div
              className={`rounded-lg p-2 ${compact ? 'bg-white/5' : theme.app.table}`}
            >
              <p className={compact ? 'text-slate-300' : theme.app.text_subtle}>
                {t('weather.wind')}
              </p>
              <p className="mt-1 font-semibold">
                {formatWindSpeed(current.wind_speed_10m, unit)}
              </p>
            </div>
            <div
              className={`rounded-lg p-2 ${compact ? 'bg-white/5' : theme.app.table}`}
            >
              <p className={compact ? 'text-slate-300' : theme.app.text_subtle}>
                {t('weather.precipitation')}
              </p>
              <p className="mt-1 font-semibold">{current.precipitation} mm</p>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {t('weather.forecastTitle')}
              </h3>
              {loading && (
                <span className="text-xs" role="status">
                  {t('weather.refreshing')}
                </span>
              )}
            </div>
            <div className={compact ? 'space-y-1' : 'grid grid-cols-5 gap-2'}>
              {forecastDays.map((day, index) => {
                const dayCondition = getWeatherCondition(day.code);
                const dayLabel = formatForecastDay(
                  day.date,
                  index,
                  locale,
                  t('weather.tomorrow'),
                );
                return (
                  <div
                    key={day.date}
                    aria-label={t('weather.forecastFor', { day: dayLabel })}
                    className={`flex items-center rounded-lg text-xs ${
                      compact
                        ? 'justify-between bg-white/5 px-3 py-1.5'
                        : 'flex-col gap-1 bg-blue-500/5 p-2 text-center'
                    }`}
                  >
                    <span className="font-medium">{dayLabel}</span>
                    <span role="img" aria-label={t(dayCondition.labelKey)}>
                      {dayCondition.icon}
                    </span>
                    <span>
                      {formatTemperature(day.high, unit)}{' '}
                      <span
                        className={
                          compact ? 'text-slate-400' : theme.app.text_subtle
                        }
                      >
                        {formatTemperature(day.low, unit)}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
