export type OfferCampaignType = 'preworkout-offers' | 'protein-offers' | 'creatine-offers' | 'all-offers'

export const OFFER_CAMPAIGN_TYPES: OfferCampaignType[] = [
  'preworkout-offers',
  'protein-offers',
  'creatine-offers',
  'all-offers',
]

export function currentOfferMonthLabel(date = new Date()): string {
  return new Intl.DateTimeFormat('es-MX', {
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Mexico_City',
  }).format(date)
}

export function offerCampaignTitle(type: OfferCampaignType, date = new Date()): string {
  const category = type === 'preworkout-offers'
    ? 'pre-entrenos en oferta'
    : type === 'protein-offers'
      ? 'proteínas en oferta'
      : type === 'creatine-offers'
        ? 'creatinas en oferta'
        : 'ofertas y paquetes'
  return `${category} del mes de ${currentOfferMonthLabel(date)} en CHOCHOLAND`
}
