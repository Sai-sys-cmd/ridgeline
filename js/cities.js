// A spread of cities to pick today's extremes from.

export const CITIES = [
  ['Phoenix', 'Arizona, United States', 33.4484, -112.074],
  ['Chicago', 'Illinois, United States', 41.85, -87.65],
  ['Miami', 'Florida, United States', 25.7743, -80.1937],
  ['Anchorage', 'Alaska, United States', 61.2181, -149.9003],
  ['Yellowknife', 'Northwest Territories, Canada', 62.456, -114.3525],
  ['Winnipeg', 'Manitoba, Canada', 49.8844, -97.147],
  ['St. John’s', 'Newfoundland and Labrador, Canada', 47.5649, -52.7093],
  ['Mexico City', 'Mexico', 19.4285, -99.1277],
  ['Bogotá', 'Colombia', 4.6097, -74.0818],
  ['Manaus', 'Amazonas, Brazil', -3.1019, -60.025],
  ['Buenos Aires', 'Argentina', -34.6131, -58.3772],
  ['Punta Arenas', 'Chile', -53.1548, -70.9113],
  ['Nuuk', 'Greenland', 64.1835, -51.7216],
  ['Reykjavik', 'Iceland', 64.1355, -21.8954],
  ['Tromsø', 'Norway', 69.6489, 18.9551],
  ['Dublin', 'Ireland', 53.3331, -6.2489],
  ['Lisbon', 'Portugal', 38.7169, -9.1399],
  ['Istanbul', 'Türkiye', 41.0138, 28.9497],
  ['Cairo', 'Egypt', 30.0626, 31.2497],
  ['Khartoum', 'Sudan', 15.5518, 32.5324],
  ['Lagos', 'Nigeria', 6.4541, 3.3947],
  ['Nairobi', 'Kenya', -1.2833, 36.8167],
  ['Cape Town', 'South Africa', -33.9258, 18.4232],
  ['Kuwait City', 'Kuwait', 29.3697, 47.9783],
  ['Delhi', 'India', 28.652, 77.2315],
  ['Yakutsk', 'Sakha, Russia', 62.0339, 129.7331],
  ['Ulaanbaatar', 'Mongolia', 47.9077, 106.8832],
  ['Tokyo', 'Japan', 35.6895, 139.6917],
  ['Hong Kong', '', 22.2783, 114.1747],
  ['Manila', 'Philippines', 14.6042, 120.9822],
  ['Singapore', '', 1.2897, 103.8501],
  ['Jakarta', 'Indonesia', -6.2146, 106.8451],
  ['Darwin', 'Northern Territory, Australia', -12.4611, 130.8418],
  ['Alice Springs', 'Northern Territory, Australia', -23.6975, 133.8836],
  ['Wellington', 'New Zealand', -41.2866, 174.7756],
  ['Honolulu', 'Hawaii, United States', 21.3069, -157.8583],
].map(([name, region, lat, lon]) => ({ name, region, lat, lon }));

const KINDS = [
  ['Hottest', (glance) => glance.temp],
  ['Coldest', (glance) => -glance.temp],
  ['Windiest', (glance) => glance.wind],
  // Nobody wins this one with a drizzle.
  ['Wettest today', (glance) => (glance.rainToday >= 1 ? glance.rainToday : -Infinity)],
];

// One city for each kind, and no city twice.
export function extremes(entries) {
  const left = entries.filter((entry) => entry.glance);
  return KINDS.flatMap(([kind, score]) => {
    if (!left.length) return [];
    const best = left.reduce((a, b) => (score(b.glance) > score(a.glance) ? b : a));
    if (score(best.glance) === -Infinity) return [];
    left.splice(left.indexOf(best), 1);
    return [{ kind, ...best }];
  });
}
