/** Main Indian cities with their centre point. A company's city is matched to this list to measure distance. */
export const CITIES: Record<string, [number, number]> = {
  Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209], 'New Delhi': [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Kolkata: [22.5726, 88.3639], Pune: [18.5204, 73.8567],
  Ahmedabad: [23.0225, 72.5714], Jaipur: [26.9124, 75.7873], Surat: [21.1702, 72.8311], Lucknow: [26.8467, 80.9462],
  Kochi: [9.9312, 76.2673], Chandigarh: [30.7333, 76.7794], Indore: [22.7196, 75.8577], Gurugram: [28.4595, 77.0266],
  Gurgaon: [28.4595, 77.0266], Noida: [28.5355, 77.391], Mysuru: [12.2958, 76.6394], Mysore: [12.2958, 76.6394],
  Coimbatore: [11.0168, 76.9558], Nagpur: [21.1458, 79.0882], Bhopal: [23.2599, 77.4126], Visakhapatnam: [17.6868, 83.2185],
  Thiruvananthapuram: [8.5241, 76.9366], Mangaluru: [12.9141, 74.856], Mangalore: [12.9141, 74.856], Hubballi: [15.3647, 75.124],
  Patna: [25.5941, 85.1376], Bhubaneswar: [20.2961, 85.8245], Guwahati: [26.1445, 91.7362], Goa: [15.4909, 73.8278],
};
const key = (city: string) => Object.keys(CITIES).find((k) => k.toLowerCase() === city.trim().toLowerCase());

/** Distance in km between two points (haversine). */
export function km(a: [number, number], b: [number, number]): number {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}
/** Distance from a point to a company's city, or null when the city is not in the list. */
export function kmToCity(me: [number, number], city: string): number | null {
  const k = key(city);
  return k ? km(me, CITIES[k]) : null;
}
