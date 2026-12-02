/**
 * Open-Meteo is the only weather provider when no Google Weather key is set
 * (e.g. the review environment). A single slow or failed first call must not
 * surface as a 503 / "Retry" in the header: one retry is made on a timeout or
 * network error, while HTTP errors are reported immediately.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OpenMeteoProvider } from '@/lib/weather/providers/openMeteoProvider';

const okBody = {
  current: {
    temperature_2m: 22,
    apparent_temperature: 21,
    precipitation_probability: 10,
    weather_code: 1,
    is_day: 1,
    wind_speed_10m: 8,
  },
  hourly: {
    time: [],
    temperature_2m: [],
    precipitation_probability: [],
    weather_code: [],
    wind_speed_10m: [],
  },
};

afterEach(() => vi.unstubAllGlobals());

describe('OpenMeteoProvider retry', () => {
  it('retries once after a timeout and succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))
      .mockResolvedValueOnce(new Response(JSON.stringify(okBody), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await new OpenMeteoProvider().getWeather({ lat: -33.77, lon: 151.11 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.temperature).toBe(22);
  });

  it('gives up after two failed attempts', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new OpenMeteoProvider().getWeather({ lat: -33.77, lon: 151.11 })).rejects.toThrow(
      'network down',
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry an HTTP error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('busy', { status: 429, statusText: 'Too Many Requests' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new OpenMeteoProvider().getWeather({ lat: -33.77, lon: 151.11 })).rejects.toThrow(
      '429',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
